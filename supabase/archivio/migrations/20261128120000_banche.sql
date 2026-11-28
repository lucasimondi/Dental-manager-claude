-- BANCHE (PO 2026-11-28: "Fai una sezione banche in Personal dove metti tutti i riferimenti compresi iban e carte
-- credito ... che abbia anche dati copiabili ed incollabili" → mockup → "Misto a e b, devono esserci tutti i codici,
-- così non devo più aprire le app banche" → "Ok crea").
-- Solo aggiunte. Una tabella del proprietario: `banche`, una riga per ogni conto o carta.
--  * Dati in chiaro (servono da copiare e cercare): banca, nome, intestatario, IBAN, BIC, ABI/CAB, filiale, gestore,
--    tipo e circuito della carta, ultime 4 cifre, scadenza, numeri per il blocco, note.
--  * `cassaforte`: i codici (numero intero della carta, CVV, PIN, codici di accesso all'home banking) cifrati
--    nel browser con AES-GCM 256 e una chiave che nasce dalla password della Cassaforte (PBKDF2, 600.000 giri).
--    Qui arrivano solo { v, iv, cipher }: il database non può leggerli e il vincolo rifiuta qualsiasi altra chiave.
--    Il sale e la verifica della password stanno in impostazioni_app ('personal:banche-cassaforte'), già del
--    proprietario. Mai a nessun modello.
-- Non si cancella: «Archivia» mette archiviato_il.

create table if not exists banche (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null check (tipo in ('conto', 'carta')),
  banca         text not null check (length(btrim(banca)) between 1 and 120),
  nome          text not null check (length(btrim(nome)) between 1 and 120),
  intestatario  text check (intestatario is null or length(intestatario) <= 200),
  societa       boolean not null default false,
  iban          text check (iban is null or iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$'),
  bic           text check (bic is null or bic ~ '^[A-Z0-9]{8}([A-Z0-9]{3})?$'),
  abi           text check (abi is null or length(abi) <= 10),
  cab           text check (cab is null or length(cab) <= 10),
  numero_conto  text check (numero_conto is null or length(numero_conto) <= 40),
  filiale       text check (filiale is null or length(filiale) <= 300),
  gestore       text check (gestore is null or length(gestore) <= 160),
  telefono      text check (telefono is null or length(telefono) <= 60),
  tipo_carta    text check (tipo_carta is null or tipo_carta in ('credito', 'debito', 'prepagata')),
  circuito      text check (circuito is null or length(circuito) <= 40),
  ultime4       text check (ultime4 is null or ultime4 ~ '^[0-9]{4}$'),
  scadenza      date,
  conto_id      uuid references banche (id) on delete set null,
  plafond       text check (plafond is null or length(plafond) <= 60),
  blocco        text check (blocco is null or length(blocco) <= 60),
  blocco_estero text check (blocco_estero is null or length(blocco_estero) <= 60),
  note          text check (note is null or length(note) <= 4000),
  colore        text check (colore is null or colore in ('blu', 'verde', 'oro', 'viola', 'rosso', 'grafite')),
  cassaforte    jsonb check (cassaforte is null or (
                  jsonb_typeof(cassaforte) = 'object'
                  and cassaforte ? 'iv' and cassaforte ? 'cipher'
                  and (cassaforte - array['v', 'iv', 'cipher']) = '{}'::jsonb
                  and octet_length(cassaforte::text) <= 20000)),
  creato_il     timestamptz not null default now(),
  modificato_il timestamptz not null default now(),
  archiviato_il timestamptz
);
create index if not exists banche_attive on banche (banca, nome) where archiviato_il is null;
create index if not exists banche_conto on banche (conto_id);

alter table banche enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'banche' and policyname = 'proprietario') then
    create policy proprietario on banche for all to authenticated
      using ((select e_proprietario())) with check ((select e_proprietario()));
  end if;
end $$;
revoke truncate, references, trigger on banche from authenticated;
revoke all on banche from anon;

-- Spazi tolti e IBAN/BIC in maiuscolo senza spazi, così si copiano sempre giusti.
create or replace function banche_tocca()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.banca := btrim(regexp_replace(new.banca, '\s+', ' ', 'g'));
  new.nome := btrim(regexp_replace(new.nome, '\s+', ' ', 'g'));
  new.iban := nullif(upper(regexp_replace(coalesce(new.iban, ''), '\s', '', 'g')), '');
  new.bic := nullif(upper(regexp_replace(coalesce(new.bic, ''), '\s', '', 'g')), '');
  new.modificato_il := now();
  return new;
end $$;
drop trigger if exists banche_tocca on banche;
create trigger banche_tocca before insert or update on banche
  for each row execute function banche_tocca();
