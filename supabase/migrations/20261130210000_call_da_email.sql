-- CALL-DA-EMAIL (2026-11-30, Luca: "Cerca di fare tutto quello che puoi tu"): lo script dell'archivio
-- mette in agenda le call lette dagli inviti .ics senza la chiave segreta dello studio. Usa la chiave
-- pubblica e un gettone (token) che sta solo nelle Proprietà dello script; qui c'è solo la sua impronta
-- SHA-256. La funzione può solo cercare, inserire o aggiornare impegni con «Link call:» nelle note.
-- ROLLBACK (solo con conferma del PO): drop function if exists public.call_da_email(text, text, bigint, jsonb);
--   drop table if exists public.call_email_gettone;
create table if not exists public.call_email_gettone (
  id        int primary key default 1 check (id = 1),
  impronta  text not null,
  creato_il timestamptz not null default now()
);
alter table public.call_email_gettone enable row level security;
revoke all on public.call_email_gettone from anon, authenticated;

create or replace function public.call_da_email(p_gettone text, p_azione text, p_id bigint, p_riga jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_note text := left(coalesce(p_riga->>'note', ''), 2000);
begin
  if p_gettone is null or not exists (
    select 1 from public.call_email_gettone g
    where g.impronta = encode(sha256(convert_to(p_gettone, 'UTF8')), 'hex')
  ) then
    raise exception 'gettone non valido' using errcode = '28000';
  end if;
  if p_azione = 'cerca' then
    select i.id into v_id from public.impegni_personali i
    where i.data_inizio = (p_riga->>'data_inizio')::date
      and i.ora_inizio = (p_riga->>'ora_inizio')::time
      and position(p_riga->>'link' in coalesce(i.note, '')) > 0
    limit 1;
    return jsonb_build_object('id', v_id);
  end if;
  if v_note not like 'Link call: http%' then
    raise exception 'nota senza link della call' using errcode = '22023';
  end if;
  if p_azione = 'inserisci' then
    v_id := (extract(epoch from clock_timestamp()) * 1000)::bigint + floor(random() * 99999)::bigint;
    insert into public.impegni_personali (id, studio_id, user_id, titolo, tipo, etichetta, data_inizio, data_fine,
      tutto_il_giorno, ora_inizio, ora_fine, note, visibile_studio, visibile_personal)
    values (v_id, '00000000-0000-0000-0000-000000000001', '79473dea-df87-40e1-9779-134de04a2acb',
      left(coalesce(nullif(p_riga->>'titolo', ''), 'Call'), 160), 'personale', 'personale',
      (p_riga->>'data_inizio')::date, (p_riga->>'data_fine')::date, coalesce((p_riga->>'tutto_il_giorno')::boolean, false),
      (p_riga->>'ora_inizio')::time, (p_riga->>'ora_fine')::time, v_note, true, true);
    return jsonb_build_object('id', v_id);
  elsif p_azione = 'aggiorna' then
    update public.impegni_personali i set
      titolo = left(coalesce(nullif(p_riga->>'titolo', ''), i.titolo), 160),
      data_inizio = (p_riga->>'data_inizio')::date,
      data_fine = (p_riga->>'data_fine')::date,
      tutto_il_giorno = coalesce((p_riga->>'tutto_il_giorno')::boolean, false),
      ora_inizio = (p_riga->>'ora_inizio')::time,
      ora_fine = (p_riga->>'ora_fine')::time,
      note = v_note,
      updated_at = now()
    where i.id = p_id and coalesce(i.note, '') like 'Link call: http%'
    returning i.id into v_id;
    return jsonb_build_object('id', v_id);
  end if;
  raise exception 'azione non valida' using errcode = '22023';
end;
$$;
revoke all on function public.call_da_email(text, text, bigint, jsonb) from public;
grant execute on function public.call_da_email(text, text, bigint, jsonb) to anon, authenticated;
