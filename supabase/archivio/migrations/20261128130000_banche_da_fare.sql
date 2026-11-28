-- BANCHE (PO 2026-11-28: "Vai tutti i punti"): le carte che scadono entro 60 giorni entrano in «Da fare».
-- Solo aggiunte. `origine` dice da dove viene un promemoria scritto dall'app ('banche:<id carta>:<scadenza>'):
-- è unica, così la stessa scadenza non crea mai due promemoria e uno segnato «risolto» non torna.
-- Le righe scritte dallo script (origine null) non cambiano.
alter table promemoria_azioni add column if not exists origine text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'promemoria_azioni_origine_unica') then
    alter table promemoria_azioni add constraint promemoria_azioni_origine_unica unique (origine);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'promemoria_azioni_origine_lunghezza') then
    alter table promemoria_azioni add constraint promemoria_azioni_origine_lunghezza check (origine is null or length(origine) <= 200);
  end if;
end $$;
