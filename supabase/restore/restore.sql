-- Puts a nightly copy (047) back. Read README.md in this folder first.
-- It only ADDS rows that are missing. It never changes or deletes a row that is there.
-- Replace the two marked places, then run it all at once. Everything happens, or nothing does.
begin;
create temp table oc_in (locked text, pw text) on commit drop;
insert into oc_in values (
$file$
PASTE THE WHOLE TEXT OF THE BACKUP FILE HERE
$file$,
'PUT THE BACKUP PASSWORD HERE');

do $$
declare d jsonb; t text; cols text; s record; n int; total int := 0; zone record;
begin
  select extensions.pgp_sym_decrypt(extensions.dearmor(trim(locked, E' \n\r\t')), trim(pw))::jsonb into d from oc_in;
  raise notice 'Copy made at %', d ->> 'made_at';
  set local session_replication_role = replica;   -- no triggers: no emails, no new codes, rows exactly as they were
  for zone in select 'auth' as sch, 'users' as tab, d -> 'users' as body
              union all select 'auth', 'identities', d -> 'identities'
              union all select 'public', x.key, x.value from jsonb_each(d -> 'tables') x loop
    continue when to_regclass(format('%I.%I', zone.sch, zone.tab)) is null or jsonb_array_length(zone.body) = 0;
    -- columns that exist now and were in the copy; columns the database works out itself are left to it
    select string_agg(quote_ident(a.attname), ', ') into cols from pg_attribute a
     where a.attrelid = format('%I.%I', zone.sch, zone.tab)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
       and zone.body -> 0 ? a.attname;
    execute format('insert into %I.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::%I.%I, $1) on conflict do nothing',
                   zone.sch, zone.tab, cols, cols, zone.sch, zone.tab) using zone.body;
    get diagnostics n = row_count; total := total + n;
    if n > 0 then raise notice '%: % put back', zone.tab, n; end if;
  end loop;
  -- Supabase cannot log in an account whose token columns are empty (null)
  for s in select column_name as c from information_schema.columns where table_schema = 'auth' and table_name = 'users'
             and column_name in ('confirmation_token', 'recovery_token', 'email_change_token_new', 'email_change_token_current', 'phone_change_token', 'reauthentication_token', 'email_change', 'phone_change') loop
    execute format('update auth.users set %I = '''' where %I is null', s.c, s.c);
  end loop;
  -- counters go on after the highest number
  for s in select c.oid::regclass::text as tab, a.attname as col, pg_get_serial_sequence(c.oid::regclass::text, a.attname) as seq
             from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
            where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and pg_get_serial_sequence(c.oid::regclass::text, a.attname) is not null loop
    execute format('select setval(%L, greatest((select coalesce(max(%I), 0) from %s), (select last_value from %s)))', s.seq, s.col, s.tab, s.seq);
  end loop;
  raise notice '% rows put back in all.', total;
end $$;
commit;
