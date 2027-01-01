# Getting data back from a nightly copy

Every night a locked copy goes to the organisers' Gmail ("Obsidian Cup backup"). The newest 14 are kept.

**Needed:** the newest good copy from before the problem, and the backup password written down when 047 was run
(while Supabase still works, running 047 again shows it). Never paste either into a chat with Claude or anyone else.

1. Stop: change nothing else, and keep the emails of the last days.
2. **Some data was deleted, the project still works:** Supabase → SQL Editor → New query → paste `restore.sql`. Open the
   file from the email with a text program, paste all of it in the first marked place, the password in the second → Run.
   It adds only what is missing. Data that was *changed* wrongly is not touched: ask Claude to compare first.
3. **The whole project is gone:** make a new Supabase project, run every file in `supabase/migrations/` in order, then
   do step 2. Settings, keys and the log-in function are set up again with `docs/SECURITY.md`.
4. Players whose login was put back choose a new password with "Forgot password" (passwords are never in the copy).
   Organisers set up the two-step login again. Photos are not in the copy: players add theirs again.
5. Accounts that were deleted on purpose after the copy was made come back too. Delete them again.

Without Supabase a copy opens with any OpenPGP program: `gpg --decrypt obsidian-cup-backup-<date>.asc`.

Tested with `supabase/tests/backup_test.mjs` (a full round trip on a pretend database). A whole new Supabase project
has not been tried yet.
