-- Synthetic checks for 20261213010000_listini_convenzioni.sql (run after the fixture and the migration).
\set ON_ERROR_STOP 1
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"studio_id":"00000000-0000-0000-0000-00000000000a"}}';
insert into public.listini (studio_id, nome, prezzi) values ('00000000-0000-0000-0000-00000000000a', 'Argonauti', '{"1": 50}');
do $$ begin
  begin
    insert into public.listini (studio_id, nome) values ('00000000-0000-0000-0000-00000000000b', 'Altro studio');
    raise exception 'FAIL: insert in another studio accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.listini (studio_id, nome, prezzi) values ('00000000-0000-0000-0000-00000000000a', 'Array', '[]');
    raise exception 'FAIL: non-object prezzi accepted';
  exception when check_violation then null; end;
end $$;
update public.patients set listino_id = (select id from public.listini where nome = 'Argonauti') where cognome = 'Rossi';
do $$ begin
  if (select count(*) from public.patients where listino_id is not null) <> 1 then raise exception 'FAIL: own listino not associated'; end if;
  if (select count(*) from public.listini) <> 1 then raise exception 'FAIL: listini visibility'; end if;
end $$;
commit;

-- Studio B cannot see studio A listini nor attach them to its patients.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"studio_id":"00000000-0000-0000-0000-00000000000b"}}';
do $$ declare lid bigint; begin
  if (select count(*) from public.listini) <> 0 then raise exception 'FAIL: cross-studio read'; end if;
  begin
    update public.patients set listino_id = 1 where cognome = 'Bianchi';
    raise exception 'FAIL: foreign listino attached';
  exception when foreign_key_violation then null; end;
end $$;
commit;

-- anon has no access.
begin;
set local role anon;
do $$ begin
  begin perform 1 from public.listini; raise exception 'FAIL: anon can read listini';
  exception when insufficient_privilege then null; end;
end $$;
commit;

-- Deleting a listino detaches the patients (they go back to the base price list).
delete from public.listini where nome = 'Argonauti';
do $$ begin
  if exists (select 1 from public.patients where listino_id is not null) then raise exception 'FAIL: ON DELETE SET NULL'; end if;
end $$;
select 'listini_convenzioni PASS' as result;
