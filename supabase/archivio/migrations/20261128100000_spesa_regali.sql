-- SPESA-REGALI (PO 2026-11-28: "Metti anche sezione spesa e regali dove ci saranno le sottosezioni dove possa
-- scrivere le cose che servono per regali Giulia e Martina (che si possa aggiungere persone compreso me) e dove io
-- possa segnare man mano le cose da prendere, con la spunta, sempre coordinata con icone personal, 3 proposte
-- grafiche" → mockup A/B/C → "C").
-- Solo aggiunte. Due tabelle del proprietario:
--  * regali_persone: le persone a cui fare regali (Giulia, Martina…) e «io» (la propria lista desideri, una sola).
--  * liste_voci:     una riga della lista della spesa (lista = 'spesa') o un'idea regalo per una persona
--                    (lista = 'regali', persona_id obbligatorio), con la spunta «preso».
-- Non si cancella: «Togli» e «Togli spuntati» mettono archiviato_il; una persona si archivia, non si elimina.

create table if not exists regali_persone (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(btrim(nome)) between 1 and 80),
  colore        text not null default '#E2852F' check (colore ~ '^#[0-9A-Fa-f]{6}$'),
  io            boolean not null default false,
  note          text check (note is null or length(note) <= 2000),
  ordine        integer not null default 0,
  creato_il     timestamptz not null default now(),
  modificato_il timestamptz not null default now(),
  archiviato_il timestamptz
);
create unique index if not exists regali_persone_un_io on regali_persone (io) where io and archiviato_il is null;

create table if not exists liste_voci (
  id            uuid primary key default gen_random_uuid(),
  lista         text not null check (lista in ('spesa', 'regali')),
  persona_id    uuid references regali_persone (id) on delete restrict,
  testo         text not null check (length(btrim(testo)) between 1 and 200),
  quantita      text check (quantita is null or length(quantita) <= 40),
  prezzo        numeric(10, 2) check (prezzo is null or prezzo >= 0),
  preso         boolean not null default false,
  preso_il      timestamptz,
  note          text check (note is null or length(note) <= 2000),
  creato_il     timestamptz not null default now(),
  modificato_il timestamptz not null default now(),
  archiviato_il timestamptz,
  check ((lista = 'spesa' and persona_id is null) or (lista = 'regali' and persona_id is not null))
);
create index if not exists liste_voci_attive on liste_voci (lista, creato_il) where archiviato_il is null;
create index if not exists liste_voci_persona on liste_voci (persona_id);

alter table regali_persone enable row level security;
alter table liste_voci enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'regali_persone' and policyname = 'proprietario') then
    create policy proprietario on regali_persone for all to authenticated
      using ((select e_proprietario())) with check ((select e_proprietario()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'liste_voci' and policyname = 'proprietario') then
    create policy proprietario on liste_voci for all to authenticated
      using ((select e_proprietario())) with check ((select e_proprietario()));
  end if;
end $$;
revoke truncate, references, trigger on regali_persone, liste_voci from authenticated;
revoke all on regali_persone, liste_voci from anon;

create or replace function liste_tocca()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_table_name = 'regali_persone' then
    new.nome := btrim(regexp_replace(new.nome, '\s+', ' ', 'g'));
  else
    new.testo := btrim(regexp_replace(new.testo, '\s+', ' ', 'g'));
    if new.preso and (tg_op = 'INSERT' or not old.preso) then new.preso_il := now(); end if;
    if not new.preso then new.preso_il := null; end if;
  end if;
  new.modificato_il := now();
  return new;
end $$;
drop trigger if exists regali_persone_tocca on regali_persone;
create trigger regali_persone_tocca before insert or update on regali_persone
  for each row execute function liste_tocca();
drop trigger if exists liste_voci_tocca on liste_voci;
create trigger liste_voci_tocca before insert or update on liste_voci
  for each row execute function liste_tocca();
