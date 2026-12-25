-- =====================================================================
-- Obsidian Cup — 033: erase the old ID numbers (owner's yes, 25 Dec 2026)
-- Safe to re-run. Run after 032_under18_and_photo_id.sql. CANNOT BE UNDONE.
--
-- Since 032 only a photo of an ID is asked for. This empties what was saved before:
-- * the full number of IDs still waiting for a check (the photo stays),
-- * the last 4 digits and the fingerprint of checked players (they stay checked).
-- Nothing else changes. The last line shows what is left: all three must be 0.
-- =====================================================================

update public.id_submissions set id_number = null where id_number is not null;
update public.profiles set id_last4 = null, id_hash = null where id_last4 is not null or id_hash is not null;

select (select count(*) from public.id_submissions where id_number is not null) as full_numbers_left,
       (select count(*) from public.profiles where id_last4 is not null) as last_digits_left,
       (select count(*) from public.profiles where id_hash is not null) as fingerprints_left;
