# Obsidian Cup website — notes for Claude

Read this first in any new session, then `docs/HANDOVER.md`.

## What this is

Official website of Obsidian Cup, a volleyball and futsal tournament
organiser in Dhaka, Bangladesh. Static site (HTML, CSS, vanilla JS) on
Vercel; every push to `main` deploys to https://obsidiancup.vercel.app.
The site owner is not a developer: explain things in plain words, show
previews, and confirm before big or irreversible changes.

**Design rule (owner, 17 Dec 2026; replaces "sample first for every design change"
and "forget my design rules" of 14-15 Dec):** small fixes and polish go live
without a sample. New looks get a sample first and go live only after her yes:
a new page, the home page layout, colours, fonts, the logo, or anything players
will clearly notice.

## Where things are

- Season settings (registration open, fixtures, rules visibility): `js/config.js`
- Translations EN/BN: `js/lang.js` (Bangla is incomplete; the owner writes Bangla,
  Claude writes English)
- Navbar and footer are injected by `js/components.js`
- Tournament details popups: `TOURNAMENTS` object in `js/main.js`
- All pages except home live in `pages/`
- See `README.md` for structure and season checklist

## Active project: player accounts

Plan and every decision so far: `docs/PLAYER-ACCOUNTS-PLAN.md`.
Legal/consent texts (English source): `docs/legal/legal-texts-en-v1.md`.
Season 5 launch plan (research, emails, history, handbook, setup steps): `docs/SEASON-5-LAUNCH-PLAN.md`.
Whole-site perfection plan to run in one go (2 Dec 2026): `docs/PERFECTION-PLAN.md`.
Keep both files updated as work progresses and decisions change.

## Moving hosts

The site must stay easy to move (owner, 13 Nov 2026). The address lives in
`site.json`; `python3 scripts/move_site.py <new address>` changes it everywhere.
`vercel.json` is the one place for redirects and security headers; after editing
it run `python3 scripts/build_host_files.py` (writes `_headers`, `_redirects`,
`.htaccess`). Never hard-code the address in page scripts (use `location.origin`),
and do not add anything that only works on one host. Steps: `docs/MOVING-HOSTS.md`.

## UI/UX skills

Taste, a11y, bans, voice, and icon library for this project live in `.ux-profile.md`.
Run `setup-ui-ux-skills` again only to change those defaults.
Before UI or microcopy work, read `.ux-profile.md`, then the matching domain skill (page-patterns, viewports, forms, surfaces, loaders, empty-states, copy, motion).
Before creating a new page, read `page-patterns` and name the pattern. Do not write page markup until the pattern is named.
Layouts must pass `viewports` at 375px and 1280px.
Before finishing UI, run `ux-audit`.

## Rules

- This repo is **public**. Never commit secrets, the Supabase `service_role`
  key, or any real player data.
- Enforce permissions in the database (Supabase Row Level Security), never
  only in page code.
- Keep images small (logos under ~420px); compress new assets.
- Motion follows `.ux-profile.md` ("Motion"): calm and showy modes for the public
  pages, switched in `js/motion-boot.js`. Keep text readable; account, organiser
  and legal pages stay calm; everything off under reduced motion.
- Tournament facts (dates, venues, results) must match the owner's Instagram
  @obsidian.volleyball and @obsidian.futsal (before Nov 2026: @obsidiancup); ask when unsure instead of guessing.
- Commit messages end with the co-author line the session provides.
