-- =====================================================================
-- Obsidian Cup — 048: the database says whether its own timers and emails still work
-- Safe to re-run. Run after 047.
--
-- Uri, 1 Jan 2027: improve what already runs. Six timers work inside the database (captain reminders,
-- places of teams that did not pay, confirming teams, starting the email job, two clean-ups). If one stopped,
-- nobody was told. Now the daily site check (scripts/email/site-check.mjs) asks this function.
-- It answers with names of timers and numbers only, never with names or addresses of people.
-- =====================================================================

create or replace function public.system_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  out jsonb := '{}'; r record; bad jsonb := '[]'; why text; ok_at timestamptz; seen boolean; job_id bigint; job_on boolean; n int; m int;
begin
  -- 1. the timers: there, switched on, and finished without an error lately
  if to_regclass('cron.job') is not null and to_regclass('cron.job_run_details') is not null then
    for r in select * from (values
        ('oc-team-reminders', 4), ('oc-release-unpaid', 4), ('oc-confirm-ready', 4), ('oc-email-kick', 4),
        ('oc-delete-unconfirmed', 50), ('oc-delete-old-emails', 50)) t(name, hours) loop
      why := null; job_id := null;
      execute 'select jobid, active from cron.job where jobname = $1 order by jobid desc limit 1' into job_id, job_on using r.name;
      if job_id is null then why := 'missing';
      elsif not job_on then why := 'switched off';
      else
        execute 'select max(start_time) filter (where status = ''succeeded''), count(*) > 0 from cron.job_run_details where jobid = $1' into ok_at, seen using job_id;
        if not seen then why := 'never ran';
        elsif ok_at is null or ok_at < now() - make_interval(hours => r.hours) then why := 'failing or stopped'; end if;
      end if;
      if why is not null then bad := bad || jsonb_build_object('timer', r.name, 'why', why); end if;
    end loop;
    out := out || jsonb_build_object('timers', bad);
  else
    out := out || '{"timers": [{"timer": "all", "why": "missing"}]}';
  end if;

  -- 2. emails: given up after five tries, or ready to go and still waiting. A welcome email waits on purpose until the address
  --    is confirmed; on a very busy day it may also wait for tomorrow.
  select count(*) into n from public.email_queue where sent_at is null and attempts >= 5 and created_at > now() - interval '48 hours'
     and coalesce(last_error, '') not like 'skipped:%';
  select count(*) into m from public.email_queue q where q.sent_at is null and q.attempts < 5 and q.template <> 'welcome'
     and q.created_at between now() - interval '7 days' and now() - interval '6 hours'
     and (q.template in ('account_deleted', 'parent_notice') or exists (select 1 from auth.users u where lower(u.email) = lower(q.to_email) and u.email_confirmed_at is not null));
  out := out || jsonb_build_object('emails_failed', n, 'emails_stuck', m);

  -- 3. sign-ups: several people tried and not one could confirm the address, so that email may not arrive
  select count(*), count(*) filter (where u.email_confirmed_at is not null) into n, m from auth.users u
   where u.created_at between now() - interval '36 hours' and now() - interval '1 hour';
  out := out || jsonb_build_object('signups', n, 'signups_confirmed', m);

  -- 4. GitHub refuses the key that starts the email job (it ends on 29 Nov 2027)
  begin
    if to_regclass('net._http_response') is not null then
      execute 'select count(*) from net._http_response where status_code in (401, 403, 404) and created > now() - interval ''24 hours''' into n;
      out := out || jsonb_build_object('email_start_refused', n);
    end if;
  exception when others then null;   -- not allowed to look: no answer, no alarm
  end;
  return out;
end;
$$;
revoke all on function public.system_health() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.system_health() to service_role;
  end if;
end $$;

-- Every run of a timer leaves a line behind, about 270 a day, and nothing ever removed them: keep 14 days.
do $$
begin
  execute $cron$select cron.schedule('oc-delete-timer-lines', '37 21 * * *', $job$delete from cron.job_run_details where end_time < now() - interval '14 days'$job$)$cron$;
exception when others then
  raise notice 'Clean-up of timer lines not scheduled: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';

select case when public.system_health() -> 'timers' = '[]'::jsonb then 'done: every timer works'
            else 'done, but show this line to Claude: ' || (public.system_health() ->> 'timers') end as result;
