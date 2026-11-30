-- CALL-DA-EMAIL (2026-11-30): notifiche puntuali scritte dallo script (es. «Call aggiunta in agenda»),
-- inviate una sola volta da notifiche-personal. Solo la chiave di servizio (script e funzione) la usa.
-- ROLLBACK (solo con conferma del PO): drop table if exists push_messaggi;
create table if not exists push_messaggi (
  id         bigint generated always as identity primary key,
  titolo     text not null check (char_length(titolo) between 1 and 120),
  testo      text not null default '' check (char_length(testo) <= 600),
  url        text not null default '/personal/',
  creato_il  timestamptz not null default now(),
  inviato_il timestamptz
);
alter table push_messaggi enable row level security;
revoke all on push_messaggi from anon, authenticated;
create index if not exists push_messaggi_da_inviare on push_messaggi (creato_il) where inviato_il is null;
