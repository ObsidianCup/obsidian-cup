# Obsidian Cup website

Official site of Obsidian Cup, a volleyball and futsal tournament organiser in Dhaka,
Bangladesh. Static HTML, CSS and vanilla JS, no build step, no framework. Player accounts,
teams and payments run on Supabase. Every push to `main` deploys live to
https://obsidiancup.vercel.app.

At the start of every session read this file, then `docs/HANDOVER.md` (where things stand
now). Topic rules load from `.claude/rules/` when you touch matching files. `docs/HISTORY.md`
holds old dated notes: look things up there, but this file and `.claude/rules/` win.

## The owner

Uriana, founder and head organiser. Not a developer.

- Write to her in plain words and short answers. Show screenshots or videos, not code.
- Give her ONE task at a time and wait for "done" (she often writes "don").
- When she must run SQL: give the raw GitHub link
  (`https://raw.githubusercontent.com/ObsidianCup/obsidian-cup/main/supabase/migrations/<file>.sql`)
  and say exactly where it goes: Supabase → SQL Editor → New query → paste → Run, then a new
  query `notify pgrst, 'reload schema';` → Run. Edge Functions go in Edge Functions, not the
  SQL Editor.
- If something fails, try another way once. If still stuck, ask her. Do not loop.
- Be careful with session limits: do not re-run checks that already passed with no change since.
- 2FA is already on everywhere. Never ask about it.
- Never suggest a lawyer. Point out legal risks plainly yourself instead.

## Phone users come first (owner, 28 Dec 2026)

Most players open the site from an Instagram link on a small Android phone (about 360px wide, in
Instagram's own browser). Design and test every change there first, then on laptops:
320px and 360px wide, larger phone text, English and Bangla, logged out and logged in.
`node scripts/site-tests/phone-checks.js <folder>` checks all of it and must end with 0 findings.

## Design changes (owner, 17 Dec 2026)

- Small fixes and polish (spacing, contrast, a cut-off word, a bug): put live without a sample.
- New looks: show a sample first (screenshots at 375px and 1280px, English and Bangla) and put
  live only after her yes. A new look is a new page, the home page layout, colours, fonts, the
  logo, or anything players will clearly notice.
- Taste, colours, type, motion and banned styles: `.ux-profile.md`.

## Rules that never change

- The repo is public. Never put secrets, keys, passwords or real player data in the repo or in
  chat. Only the Supabase Project URL and the publishable key may appear. Secret keys go
  straight into Supabase or GitHub settings, entered by her.
- Never copy player details from screenshots or from her Notion roster pages anywhere.
- No AI-generated images of players. No tracing or copying other people's art. Her own
  drawings (`assets/lineart/`) may be used only as line art.
- Tournament facts (dates, venues, fees, results, team names) must match Instagram
  @obsidian.volleyball and @obsidian.futsal (before Nov 2026: @obsidiancup). Ask when unsure.
- No placeholder text or images on the live site.
- Bangla follows `docs/translation/BANGLA-VOICE.md`: Prothom Alo sports style, no pronouns
  (no আপনি/তুমি/আমরা), the idea not the words, spoken not textbook.
- Permissions are enforced in the database (Row Level Security), never only in page code.
- Never guess a person's gender from a photo. Never write "football" (the sport is futsal).
- Commit messages end with the co-author lines the session provides.

## Git

- Clone with `--depth=1000` (a shallow clone breaks merges). Work on `main`.
- After every push to `main` also run `git push origin main:redesign`.
- `main` is protected: no force push, no deletion, no history rewrite.

## Where things are

- Season switches (registration open, fixtures, rules in the menu, accounts): `js/config.js`
- Menu, footer, language switch: `js/components.js`
- Translations: `docs/translation/site-text.json` → `python3 scripts/build_bn.py` → `js/lang-site.js`;
  also `js/lang.js` and `js/oc-accounts.js` (OC_TEXT)
- Pages other than home: `pages/`; each has its own `js/page-*.js` (no inline scripts or styles)
- Database: `supabase/migrations/` (numbered), tests in `supabase/tests/`
- Rules PDF for players: `assets/rules/`, built from `pages/rules.html` by `scripts/build_rules_pdf.py`; never edit it by hand
- Legal texts (English source): `docs/legal/legal-texts-en-v1.md`
- Plans: `docs/PERFECTION-PLAN.md`, `docs/SEASON-5-LAUNCH-PLAN.md`, `docs/PLAYER-ACCOUNTS-PLAN.md`
- Security state: `docs/SECURITY.md`

## Hosting

The site must always stay movable to another domain or host (owner, 28 Dec 2026). The address is
set in `site.json`; `python3 scripts/move_site.py <new address>` changes it everywhere, and
`--check` (also run on every push, `address-check.yml`) fails if it is written where the script
would miss it. In page scripts use `location.origin`, never a hard-coded address. Redirects and
security headers live in `vercel.json`; after editing it run `python3 scripts/build_host_files.py`.
Add nothing that works on only one host. A Cloudflare Worker copy is updated on every push
(`wrangler.jsonc`). Moving, step by step: `docs/MOVING-HOSTS.md`.

## Privacy

- Public pages set no cookies and contact no other company until a visitor presses Allow in the
  cookie question (`js/analytics.js`, on since 29 Dec 2026). Never load Google Analytics for logged-in
  players or on account, organiser or legal pages, and never send it anything from an account.
  Privacy Notice 1.6 describes this: a change needs a new version of the notice first.
- No new outside service, script or package without asking her first.

## Before saying a change is done

1. Serve the site on `localhost:8765` and run the matching tests in `scripts/site-tests/`
   (see its README). All of them run again by themselves after the push (`tests.yml`): look at the result. Database changes: run `supabase/tests/rls_test.mjs`.
2. UI changes: check 375px and 1280px, English and Bangla; run `ux-audit`.
3. Test logged out as well as logged in.
4. After a database change, ask her to open Supabase → Advisors → Security Advisor and send a
   screenshot.
5. Update `docs/HANDOVER.md`: keep it under 150 lines; move finished items to `docs/HISTORY.md`.
