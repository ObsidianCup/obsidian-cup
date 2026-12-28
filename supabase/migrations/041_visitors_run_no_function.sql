-- =====================================================================
-- Obsidian Cup — 041: visitors run no database function, again
-- Safe to re-run. Run after 040.
--
-- 014 closed every function that existed then; five small helpers made later
-- (they only tidy text, they show no data) were open to visitors again.
-- =====================================================================

do $$
declare
  r record;
  has_service boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  for r in
    select p.oid::regprocedure as sig,
           has_function_privilege('authenticated', p.oid, 'execute') as for_players,
           has_service and has_function_privilege('service_role', p.oid, 'execute') as for_job
      from pg_proc p
      join pg_roles o on o.oid = p.proowner
     where p.pronamespace = 'public'::regnamespace
       and p.prokind = 'f'
       and o.rolname = current_user          -- only our own functions, never an extension's
  loop
    execute format('revoke all on function %s from public, anon', r.sig);
    if r.for_players then execute format('grant execute on function %s to authenticated', r.sig); end if;
    if r.for_job then execute format('grant execute on function %s to service_role', r.sig); end if;
  end loop;
end $$;
