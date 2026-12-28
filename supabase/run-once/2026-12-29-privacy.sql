-- Obsidian Cup, 29 Dec 2026. One file to run once (safe to run again):
-- registers Privacy Notice 1.6 (Google Analytics, only after the visitor says yes).
-- It changes no player data. Same lines as supabase/seed/legal_documents.sql.

insert into public.legal_documents (key, version, lang, title, sha256, url) values
  ('privacy', '1.6', 'en', 'Obsidian Cup Privacy Notice', 'daef0bcc3a31d1d65a38dc4e610bb93f004e03729f8ec94b117a1afd917f461d', '/legal/en/privacy-1.6.md')
on conflict (key, version, lang) do update set title = excluded.title, sha256 = excluded.sha256, url = excluded.url;

select case when exists (select 1 from public.legal_documents where key = 'privacy' and version = '1.6')
       then 'done: Privacy Notice 1.6 is registered' else 'something is missing' end as result;
