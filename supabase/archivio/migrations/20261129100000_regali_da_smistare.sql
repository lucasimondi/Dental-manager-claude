-- SPESA-REGALI fase 2 (PO 2026-11-29: "Questi sono alcuni regali da scegliere e mettere nel personal, dammi la
-- possibilità di scegliere a chi metterli, deve anche esserci possibilità di acquisire foto da foto e da fotocamera
-- per inserire automaticamente i regali e le idee e scegliere a chi metterli").
-- Un'idea regalo può restare «Da smistare» (senza persona) finché Luca non sceglie a chi darla: il vincolo che
-- obbligava la persona per i regali diventa «la spesa non ha mai una persona». Nessun dato toccato: le righe che
-- rispettavano il vincolo vecchio rispettano anche quello nuovo (il vincolo si allarga soltanto).
-- In più `negozio` (dove si compra: Amazon…) per le idee lette da una foto.

alter table liste_voci add column if not exists negozio text check (negozio is null or length(negozio) <= 80);

do $$
declare c record;
begin
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.liste_voci'::regclass and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%persona_id IS NOT NULL%'
  loop
    execute format('alter table liste_voci drop constraint %I', c.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conrelid = 'public.liste_voci'::regclass and conname = 'liste_voci_spesa_senza_persona') then
    alter table liste_voci add constraint liste_voci_spesa_senza_persona check (lista = 'regali' or persona_id is null);
  end if;
end $$;
