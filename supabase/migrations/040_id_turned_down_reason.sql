-- =====================================================================
-- Obsidian Cup — 040: a player whose ID is turned down is told why
-- Safe to re-run. Run after 039_automatic_reminders.sql.
--
-- Until now the email guessed ("usually the photo is blurry...") and the account said
-- nothing: the player only saw the empty form again. Now the organiser picks a reason,
-- and the player reads it in the email and in the account until a new ID is sent.
-- =====================================================================

alter table public.profiles add column if not exists id_redo_at timestamptz;   -- no update grant: only the functions below
alter table public.profiles add column if not exists id_redo_why text;
alter table public.profiles drop constraint if exists profiles_id_redo_why_check;
alter table public.profiles add constraint profiles_id_redo_why_check
  check (id_redo_why in ('blurry', 'cut_off', 'differs', 'no_dob', 'wrong_type'));

-- a new ID, or an ID that is checked, clears the note
create or replace function public.id_redo_clear()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set id_redo_at = null, id_redo_why = null where id = new.player_id and id_redo_at is not null;
  return new;
end;
$$;
revoke all on function public.id_redo_clear() from public, anon, authenticated;
drop trigger if exists id_redo_clear on public.id_submissions;
create trigger id_redo_clear after insert or update on public.id_submissions
  for each row execute function public.id_redo_clear();

create or replace function public.admin_reject_id(p_player uuid, p_why text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_why is not null and p_why not in ('blurry', 'cut_off', 'differs', 'no_dob', 'wrong_type') then raise exception 'bad_reason'; end if;
  delete from public.id_submissions where player_id = p_player;
  if found then
    update public.profiles set id_redo_at = now(), id_redo_why = p_why where id = p_player;
    insert into public.email_queue (to_email, template, lang, data)
    select p.email, 'id_again', coalesce(p.language, 'en'), jsonb_build_object('name', coalesce(p.display_name, p.legal_name), 'why', p_why)
      from public.profiles p where p.id = p_player and p.email is not null;
  end if;
end;
$$;
revoke all on function public.admin_reject_id(uuid, text) from public, anon;
grant execute on function public.admin_reject_id(uuid, text) to authenticated;
-- an organiser page that was open before this change still sends no reason
create or replace function public.admin_reject_id(p_player uuid)
returns void language sql security definer set search_path = '' as $$ select public.admin_reject_id(p_player, null::text) $$;
revoke all on function public.admin_reject_id(uuid) from public, anon;
grant execute on function public.admin_reject_id(uuid) to authenticated;

notify pgrst, 'reload schema';
