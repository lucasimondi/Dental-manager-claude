-- BANCHE passo 2 (PO 2026-11-29: "Ok, partiamo con Enable Banking e SumUp"): saldi e movimenti letti dalle banche.
-- Solo aggiunte. Tutto in sola lettura verso le banche: nessun pagamento è possibile.
--  * banche_collegamenti: un consenso PSD2 dato a una banca tramite Enable Banking (180 giorni al massimo) o il
--    collegamento SumUp. La sessione e lo stato del ritorno li vede e li scrive solo la funzione `banche-collega`
--    (chiave di servizio): l'app legge solo banca, stato e scadenza.
--  * banche: per ogni conto collegato l'id del conto presso il fornitore, il saldo e quando è stato letto.
--  * banche_movimenti: i movimenti contabilizzati (non quelli in attesa, che cambiano), uno per id esterno; per SumUp
--    gli incassi del POS con commissione e data di accredito. Scritti solo dalla funzione, letti dall'app.
-- Le chiavi (Enable Banking e SumUp) stanno solo nei segreti delle Edge Functions, mai nel database o nell'app.
-- Niente cancellazioni: «Scollega» mette lo stato 'revocato', i movimenti restano.

create table if not exists banche_collegamenti (
  id                   uuid primary key default gen_random_uuid(),
  fornitore            text not null check (fornitore in ('enable_banking', 'sumup')),
  banca                text not null check (length(btrim(banca)) between 1 and 160),
  paese                text check (paese is null or paese ~ '^[A-Z]{2}$'),
  tipo_cliente         text not null default 'personal' check (tipo_cliente in ('personal', 'business')),
  stato                text not null default 'in_attesa' check (stato in ('in_attesa', 'attivo', 'scaduto', 'revocato', 'errore')),
  valido_fino          timestamptz,
  ultimo_aggiornamento timestamptz,
  ultimo_errore        text check (ultimo_errore is null or length(ultimo_errore) <= 1000),
  sessione             text check (sessione is null or length(sessione) <= 200),
  stato_ritorno        text check (stato_ritorno is null or length(stato_ritorno) <= 200),
  ritorno_app          text check (ritorno_app is null or length(ritorno_app) <= 300),
  creato_il            timestamptz not null default now(),
  modificato_il        timestamptz not null default now()
);
create unique index if not exists banche_collegamenti_stato_ritorno on banche_collegamenti (stato_ritorno) where stato_ritorno is not null;

alter table banche add column if not exists collegamento_id uuid references banche_collegamenti (id) on delete set null;
alter table banche add column if not exists esterno_uid text check (esterno_uid is null or length(esterno_uid) <= 200);
alter table banche add column if not exists saldo numeric(14, 2);
alter table banche add column if not exists saldo_valuta text check (saldo_valuta is null or saldo_valuta ~ '^[A-Z]{3}$');
alter table banche add column if not exists saldo_tipo text check (saldo_tipo is null or length(saldo_tipo) <= 20);
alter table banche add column if not exists saldo_al timestamptz;
create unique index if not exists banche_esterno_uid on banche (esterno_uid) where esterno_uid is not null;

create table if not exists banche_movimenti (
  id            uuid primary key default gen_random_uuid(),
  voce_id       uuid not null references banche (id) on delete cascade,
  id_esterno    text not null check (length(id_esterno) between 1 and 300),
  data          date not null,
  data_valuta   date,
  importo       numeric(14, 2) not null,
  valuta        text not null default 'EUR' check (valuta ~ '^[A-Z]{3}$'),
  descrizione   text check (descrizione is null or length(descrizione) <= 1000),
  controparte   text check (controparte is null or length(controparte) <= 300),
  commissione   numeric(14, 2),
  accredito_il  date,
  tipo          text check (tipo is null or length(tipo) <= 60),
  creato_il     timestamptz not null default now(),
  unique (voce_id, id_esterno)
);
create index if not exists banche_movimenti_voce_data on banche_movimenti (voce_id, data desc);

alter table banche_collegamenti enable row level security;
alter table banche_movimenti enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'banche_collegamenti' and policyname = 'proprietario_legge') then
    create policy proprietario_legge on banche_collegamenti for select to authenticated using ((select e_proprietario()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'banche_movimenti' and policyname = 'proprietario_legge') then
    create policy proprietario_legge on banche_movimenti for select to authenticated using ((select e_proprietario()));
  end if;
end $$;
-- L'app legge soltanto; scrive solo la funzione con la chiave di servizio. Sessione e stato del ritorno non si leggono.
revoke all on banche_collegamenti, banche_movimenti from anon;
revoke all on banche_collegamenti, banche_movimenti from authenticated;
grant select (id, fornitore, banca, paese, tipo_cliente, stato, valido_fino, ultimo_aggiornamento, ultimo_errore, creato_il, modificato_il) on banche_collegamenti to authenticated;
grant select on banche_movimenti to authenticated;
-- Le colonne del collegamento in `banche` (collegamento_id, esterno_uid, saldo…) le scrive solo la funzione: l'app può
-- aggiornare solo le colonne che già usava (in Postgres un permesso sulla tabella vale per tutte le colonne, quindi si
-- toglie e si ridà colonna per colonna).
revoke update on banche from authenticated;
grant update (tipo, banca, nome, intestatario, societa, iban, bic, abi, cab, numero_conto, filiale, gestore, telefono,
  tipo_carta, circuito, ultime4, scadenza, conto_id, plafond, blocco, blocco_estero, note, colore, cassaforte, archiviato_il)
  on banche to authenticated;

create or replace function banche_collegamenti_tocca()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.modificato_il := now();
  return new;
end $$;
drop trigger if exists banche_collegamenti_tocca on banche_collegamenti;
create trigger banche_collegamenti_tocca before update on banche_collegamenti
  for each row execute function banche_collegamenti_tocca();
