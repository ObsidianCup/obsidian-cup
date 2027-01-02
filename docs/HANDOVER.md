# Handover: where things stand now

Last updated 1 Jan 2027. Keep this file under 150 lines: what is true today, what is next,
what she still has to answer. When something is finished, move its note to `docs/HISTORY.md`.
Rules live in `CLAUDE.md`, `.claude/rules/` and `.ux-profile.md`, not here.

## State today

- About has "Partner with us" (`#partner`, her yes 29 Dec); its numbers are the ones on Home, change both together.
- VERCEL LIMIT: free plan, 100 deployments in 24 h. Reached 28 Dec 22:30 UTC, half of it previews, so `redesign` no longer
  builds (vercel.json `git`). Collect changes and push rarely; a push that was refused goes live with the next one.
- Live: https://obsidiancup.vercel.app (Vercel, every push to `main`). Cloudflare Worker copy
  at obsidian-cup.obsidiancup-official.workers.dev is up to date with `main`. The red "Workers Builds" check is a
  second build of each commit (it seems to be the `redesign` preview); the main one succeeds.
- Movable to any domain (28 Dec): rehearsed on a local copy, every page worked. `address-check.yml` guards it on every
  push. Steps in order: `docs/MOVING-HOSTS.md`. Log-in on a new address can only be tested once a domain exists.
- Look: dark "Obsidian Glass", soft corners everywhere (tokens `--r-s/--r-m/--r-l` in
  `css/glass.css`), bold public pages (`css/brand.css`), showy motion on public pages.
- Phone users come first (28 Dec, see `CLAUDE.md`): checked at 320 to 412px with larger phone text; run `phone-checks.js`.
- Bad-day test (28 Dec, `bad-day-checks.js`): no internet, database down, Instagram's browser, iPhone ID photos, Back button.
  Inside Instagram Google log-in is refused by Google, so the page offers "Open in Chrome" or email instead.
- Player accounts are public (since 16 Nov). My account tabs: Home, Profile, Team, Trophy room,
  Settings. Organiser page `/pages/admin.html` (two-step login).
- Teams and bKash transaction IDs are built (migration 026, 1 Dec). Payments wait for the
  official bKash number.
- Levels: only the main national team and service teams are not allowed (027, run 7 Dec).
- Under-18 "my parent or guardian agrees" tick on the required-details step (migration 029,
  17 Dec). 029 run 18 Dec. Replaced for ID checks by 032 (below).
- Every profile photo waits in "New photos" for approval (030); organisers can ask for a new one there or in a look-up.
- Player stories form saves to `player_stories` (migration 028). 028 has been run (its
  table shows in the 25 Dec Security Advisor list).
- Under 18 + photo ID only: LIVE 25 Dec (032 and 033 run). Player of 13 to 17 ticks "my parent agrees" and gives
  the parent's email in the ID form; the parent gets one email; times in `parent_notices`; organiser button "The
  parent does not agree". Under 13 stays closed. No ID numbers asked for or stored; old ones erased (0, 0, 0).
  Tournament details in emails fill in from the Tournaments tab (`letter()` in `templates.mjs`).
- ID already seen (owner, 28 Dec; migration 038: she ran it 28 Dec, her word): in the player list, "Mark ID as already seen"
  verifies a known player without an ID photo (`admin_id_seen`; who and when in `id_seen_by`, `id_seen_at`). Email `id_seen`.
  Under 18: verified when the parent step is done. The photo is still approved on its own. "Verified" is the result;
  "ID photo checked" and "ID already seen" are the two ways to get there. Adds one Advisor warning.
- Automatic reminders (28 Dec): migration 039, she ran it 28 Dec (Advisor after it: 0 errors, 79 warnings, as expected). Hourly 9 to 21 Dhaka
  (`team_reminders`), each once (`auto_notices`): captain and vice: join requests waiting a day, paid but not complete (12 and 7 days before),
  new dates or venue (after an hour), match day (1 to 2 days before, needs a venue), thank you. Organisers: how much waits (morning; evening
  if a payment waits). At once: player whose ID or photo is turned down. A person still accepts players and marks payments.
- Team dashboard: LIVE 28 Dec (her yes): four steps with one
  filled button, the rest in rows that open, picture guide for bKash (`js/bkash.js`). A pasted bKash message leaves only the transaction ID;
  the organiser page compares payments with text from the bKash app. Her bKash number is a personal account (28 Dec), so Send Money
  (`bkashWay` in `js/config.js`); the number itself goes only in Tournaments, never in the repo.
- First-timers (29 Dec): every step says what to do and what happens next; keep it that way. The tabs Home, Profile, Team, Trophy room show only
  inside My account after the 5 sign-up steps; logged-in people also find them in the menu on every page (`.g-menu-acc`).
- Critical review (29 Dec), organiser side: a photo sent again showed as the OLD one until a reload, only the newest 1,000 accounts were listed,
  typed corrections were lost after each approval (all fixed). New: "Show players", "Match-day list" to print, emergency contact in the look-up,
  payment policy at `legal.html?doc=payment`. "I agree" step LIVE 29 Dec (Uri: "put all live"): tick boxes when starting or joining
  a team, saved in `consent_records`; all texts readable at `legal.html`. `supabase/run-once/2026-12-29-agree.sql` (040, 041, texts) run
  29 Dec and checked with `site-check.yml`; Terms 1.3 (13 or older) live, everyone agrees again at log in. Turned-down ID now needs a reason, which the player reads (040; works without it, minus the reason).
- Emails: GitHub Action `send-emails.yml`, `EMAIL_MODE` = live since 18 Nov (checked in
  the job logs 25 Dec: every run works, last real email sent 14 Dec). No parent email has gone out yet.
- Daily site check (28 Dec, `site-check.yml`): pages, log-in, database and the email job; if something is wrong, one email to
  the organisers' own Gmail. It also keeps GitHub from switching the email job off after 60 quiet days.
- Limits to know (checked 28 Dec): Gmail 500 emails a day, shared by the queue (stops at 300) and confirm/reset emails;
  Supabase rate limits per internet address per 5 minutes, raised 28 Dec (her word): sign-ups and recovery 150, password
  sign-ins 150, confirm links 100. Emails stay at 100 an hour, so at most 100 email sign-ups an hour;
  free Supabase has no backups of its own (ours: 047 below), 500 MB database, 1 GB files. Breach and lost-phone steps:
  `docs/IF-SOMETHING-GOES-WRONG.md`.
- Reset link (25 Dec): the new-password page also asks for the 6-digit app code, only if the account has two-step login.
- SEASON 5 PLAN (Uri, 29 Dec; NOT announced, never on the site): boys, girls, U19; at most 6 teams each (18). Every match best of 3 (25, 25, 15).
  2 groups of 3, semi-finals, final: 27 matches. Days 1 and 2 on 2 courts (12 + 12), day 3 only the 3 finals on 1 court. 7:30 am to daylight.
  Prize money at least for boys; sponsors wanted. Venue: Shaheed Noor Hossain National Volleyball Stadium, Purana Paltan, Dhaka-1000
  (https://maps.app.goo.gl/5cMZ5oJNz7iorQJm8). Still open: dates, booking, fees.
- SPONSORS (29 Dec): partner pitch (slides and PDF), brand list and ready messages are done, in the project Library (`sponsors/`) and
  Claude Docs, not in this public repo. Nobody has been contacted; she sends them herself. The pitch says 48 team entries, 20 of them
  girls' teams, and leaves out "575+ players" (close to 48 x 12, people may be counted twice).
  30 Dec: letterhead with the OC logo (Word, PDF, Canva background), A4 portfolio, pitch with real site photos and a sponsor letter,
  Portfolio and pitch remade 30 Dec in the look the founder picked, "In the air": ice blue and ink, very big numbers, player cutouts over photos. No pink, no header on every page, never the photo of the setter seen from behind. Post views shown as past results only. The original photo files are gone (the ones on the site, up to about 1,900 px, are the best there are), so big people are shown as a dot print and team photos are kept small.
  A sheet with 99 brands to ask ("Season 5 sponsor list") is ready; the founder writes to them.
  all in the Library under `sponsors/`. Photos are the ones already on the site; no amounts of money in this repo.
- LIMIT (042): a place is taken when the payment is SENT; unpaid teams go on the waitlist when a category is full; an offer holds 24 h.
  `2026-12-29-places.sql` run 29 Dec. Uri, 29 Dec: last day to pay AND half refund both until 5 days before (043).
- READY FIRST (044, Uri 29 Dec): pay only when min. players are in and all are ready (ID, photo, consent, level); first to finish and pay gets
  the place. IDs sent before the deadline but checked later: no late charge, 24 h after the last check. ID asked again and missing at the lock:
  player off, others play; too few left: place lost, half back; fake ID: disqualified, no refund. `2026-12-29-ready-first.sql` is run
  (site-check, 29 Dec 04:27: nothing left to register), Payment Policy 1.5 in use. Must-read pages live in the Team tab (`mustRead` in
  js/account-team.js, texts `mrCap*`/`mrPly*`), once per tournament and device.
- BUG HUNT (045, 29 Dec): `supabase/run-once/2026-12-29-bug-hunt.sql`, run by her 30 Dec (Dhaka). `site-check.yml` now also checks daily that strangers cannot read private tables. Paid teams keep
  their minimum and lock 5 days before (Dhaka midnight); captain without an ID: the vice captain (else the longest member) leads; "Give the place
  back" for a team lost over IDs by mistake; waitlist told when no place opens; letters 3 days before the deadline (`team_finish`, `player_finish`);
  somebody who only asked to join sees no payment or players; bKash number only for the captain of a ready team; urgent IDs first in the queue.
- Payment rules (owner, 28 Dec): pay to get a place, a limit per category (042), one deadline, another deadline for a team
  that asks, 100 taka per late day, reminder to captain and vice captain a day before. Live: she ran 034
  on 28 Dec (her word; it cannot be checked from the cloud session). Security Advisor: 034 adds functions
  logged-in players may call (`my_team_terms`, `admin_team_terms`, `admin_set_team_deadline`, `captain_set_vice`),
  so expect 85 warnings, not 81.
- Last gaps in registration (28 Dec): migration 035, she ran it 28 Dec (her word). A category with teams cannot be removed
  (and can be edited); a captain can withdraw an unpaid team, organisers any team; the first "not found" gives 24 hours
  at the price of the day it was sent (once per team); a confirmed team can change players until 5 days before; invoice
  email when a payment is received. A tournament opens only with fee, deadline, bKash number and a category. 035 adds
  `withdraw_team`: 86 warnings. Injury swaps in the last 5 days: no button, organisers have no page for it yet.
- Stress test (28 Dec, private copy; `crowd.js`, `phone.js` in the Library, `practice-run/`): 60 teams and 660 players at
  once, races at the deadline, phone mistakes. Database fixes are in 036, page and email-job fixes are live.
- Opening day emails: Gmail allows about 500 a day, sign-up emails included (100 an hour in Supabase). 036 counts them and
  lets welcome emails wait. More than about 400 sign-ups in one day needs a bigger sender (her choice, not asked yet).
- Migrations 034 to 036 are run (seen in the Advisor list of 28 Dec 11:01 UTC): each category can have its own fee; a team can name a coach (only
  a name, optional, not in the squad count; erased when the tournament is Finished). 36 adds `captain_set_coach`: 87
  warnings. The Season 5 fees are known but not announced: keep the amounts out of the repo and public pages. At most
  12 players with the captain (already the default and in the Rules). Form values: project Library, `season-5/`. `events.pay_by / late_fee_per_day / late_days`; `teams.slot_held_until`
  is now one team's own deadline; `pay_hours` and the late price are no longer used. Emails: `teamLetter`. 034 also frees
  players and team name after a release. A tournament cannot be opened without a deadline.
- Rules in the menu (`rulesVisible: true`). Rules PDF (28 Dec): `/assets/rules/obsidian-cup-rules.pdf` and `-bn.pdf`,
  built from the Rules page by `scripts/build_rules_pdf.py`; `rules-pdf.yml` builds them again when the rules change.
- GOOGLE ANALYTICS: ON since 29 Dec (Uri's yes), only after a visitor presses Allow; never logged in, never on account or legal pages. Test: `cookie-checks.js`.
  Still to check: her Realtime report shows a visit (the real Google cannot be reached from the cloud session).
- **Opening registration:** set `registrationOpen: true` and `foundingUntil: "<that day>"` in `js/config.js` at the same
  time as "Open for registration" on the organiser page. Then Register shows in the menu, and the home page and
  `pages/register.html` say it is open and link to My account → Team. Off until then. Test: `quality-checks.js`.

- Late payments (owner, 28 Dec): after the deadline a team can pay any day, 100 taka per day, until the end of the day
  5 days before the first day (043; was 3 in 037); then no payment. Migration 037: she ran it 28 Dec (her word). It also registers Payment Policy
  1.3 (live file `legal/en/payment-1.3.md`), adds 5 indexes, closes 5 trigger functions and lets organisers take back a payment marked as received by mistake (`admin_undo_payment`), and deletes
  copies of emails after 6 months (nightly, `oc-delete-old-emails`). After it the Advisor shows
  about 78 warnings instead of 87. `late_days` is no longer used; late charge 0 = no late payments; the form takes whole
  days (23:59:59 Dhaka); no team deadline can be later than that last day; a wrong transaction ID can still be
  corrected for 24 hours, never past the first day. A tournament needs a first day before it can open.
  A late team joins the published list when confirmed and is locked at once (`rules3-15`).

- NIGHTLY BACKUP (047, Uri's yes 1 Jan): `backup.yml` runs at night, the database locks the copy itself (password in Vault, `backup_password`;
  nobody but the organiser has it written down), `backup.mjs` mails it to the organisers' own Gmail, removes copies older than 14 days, and
  `site-check.yml` warns after 2 days without one. Never store a copy in this public repo or as a GitHub artifact. 047 run and first real copy sent
  1 Jan (log). Advisor after it, as worked out from the files: 0 errors, 91 warnings, 9 suggestions. `backup.yml` by hand with `only_clean` runs just the clean-up. GMAIL_USER has a stray word in front; `own-address.mjs` copes. Restore: `supabase/restore/`.
  Privacy Notice: add "locked backup copies: 14 days" to the next version. Ideas list with the next automations: thread of 1 Jan (tests on
  every push, alarm for the reminder timers, results from the scoring page, timetable maker).
- THE SITE WATCHES ITSELF (1 Jan, Uri): `tests.yml` runs every test after each push and on Mondays; a test that fails twice on main = one email.
  It warns, it does not hold a push back. `site-check.yml` now also asks: timers in the database and stuck emails (`system_health`, 048),
  sign-ups nobody can confirm, live site older than the repo, match tables closed to strangers. Every 3 hours while a tournament is open.
  If our Gmail refuses to send the alarm, it opens an issue in the repo, which GitHub emails to the owner. 048 run 1 Jan, checked in the log: 0 timers with trouble.
- MATCHES AND SCORING (046, 30 Dec): `pages/score.html` for organisers, helpers (join with a code) and captains; not in the menu, linked from the
  organiser page and, for a captain with a match, from the Team tab. Rules of the score: `js/score-engine.js` (every tap is a note that is never changed;
  undo and corrections are notes too). `046_match_scoring.sql` has been run (practice match seen working 30 Dec). Swap sides (this phone, this match only) sits beside the scores;
  organisers delete any match, also one going on, from the list. Tests: `score-engine-test.js`,
  `score-checks.js`. Still to do: real phones still to be tried. No public results yet.

## Decisions waiting for her (ask one at a time)

From the 17 Dec rules review (doc: "Obsidian Cup: rules review and new ideas"):

1. bKash: Personal Retail Account (free to receive, Tk 30,000 a day limit) or Merchant account.
   Depends on fee × number of teams paying on one day.
2. Buy the domain and leave the free Vercel plan (non-commercial only) before teams pay. She has chosen a name and buys it in January 2027 (28 Dec); keep the name out of this public repo until it is bought.

Safety, in this order (28 Dec): backup file and recovery codes; second organiser; named adult for child safety; first aid person and
hospital for match day; should a parent answer yes before the ID check (today the player says it, the parent can say no)?

Older open questions:

- Season 5 dates, venue, payment deadline.
- Rules page: a line about shortened sets, and match points for a one-set match (suggested 3 and 0).
- Season 4 team lists (U19 boys 5 teams, girls open age 6 teams).
- Does Instagram number volleyball seasons 1 to 4 like the site?
- Super Cup (Season 3) boys runner-up: Zenith?

## Next work, in order

1. Rest of `docs/PERFECTION-PLAN.md`: B2 manual checks (TalkBack, drag alternatives,
   consistent help), B5 design inventory, B6 / section 12 procedures, B1 dry run, email
   capacity, second organiser account.
2. Payments last: bKash number, Season 5 in Tournaments, Payment Policy 1.3 seed
   (`supabase/seed/legal_documents.sql`).

## Bangla for her to read

New 30 Dec: the whole scoring page (`js/score-words.js`) and `scOrg`, `scCap`, `scCapNote`.

All of the site's Bangla was rewritten on 28 Dec so it no longer reads like a translation (her request): about 900 lines
on the pages, the account, errors, emails and the Bangla privacy page. She has not read it all yet; ask her to look at the Rules page,
the level questions and the parent email first. How it is written now: `docs/translation/BANGLA-VOICE.md`, rules 5 to 9.
Photo descriptions, button names for screen readers and browser tab titles are in Bangla too (attr-* in site-text.json, `ocPutNames` in `js/lang.js`).
New 29 Dec: the cookie question (`cookies*`, `footerCookies` in `js/lang.js`) and the cookie part of `legal/bn/privacy-1.6.md`.
The Terms, media, payment and guardian texts still have no Bangla. Registration-day posts are in `docs/REGISTRATION-DAY-PLAN.md`.

## Things that expire
- Email job key in Supabase Vault (`github_email_job_token`): 29 Nov 2027.
- `/.well-known/security.txt` date: renew before 1 Nov 2027.
- The domain, once bought: yearly.

## Known small issues
- Hero photo: no bigger original exists (she sent all she has, 18 Dec). Live copy is gently
  sharpened (`hero-spike-v2.jpg`, `-tall-v2.jpg`).
- Privacy Notice 1.6 is live (29 Dec), Bangla copy in `legal/bn/`: players agree again at log in. Before raising a version, run
  `site-check.yml` and read its log: it lists texts the database does not know yet.
- `pages/fixtures.html` with `tournamentActive: true` shows only a heading from `js/config.js` (still Season 4,
  English only), no match list. Needs the Season 5 dates first.

## Log
- 28 Dec: banner photos, Uri's decision, do not swap again: volleyball stays the ORIGINAL `set-at-net.webp` (the enhanced
  one redrew faces and is removed); girls' futsal uses Uri's enhanced `futsal-team-2.webp` (original kept beside it).
  Volleyball page banner: enhanced `block-at-net-2.webp`, original pixels on the hitter's name and sleeve (Uri told). Huddle: enhanced `huddle-2.webp`; the tool had rewritten the lettering on two shirts and the banner
  behind the net, so those three spots are the original photo's own pixels. Check every enhanced photo for changed
  names and numbers before using it.
- 1 Jan 2027: critical round on what exists. Scoring: 800 simulated matches, no wrong score. Fixed: repeated fake-ID sentence in the rules,
  register steps lined up, About reads in order, organiser page (Look up always in view, clear dates, every box has its label).
- 2 Jan 2027: five-layer check (works, goes wrong, accessibility, speed, design), then every finding doubted. Real faults fixed: the security header
  forbade keeping the screen on while scoring (`screen-wake-lock`); the scoring page opened offline only from the second visit; an old log-in on dead
  Wi-Fi showed "Log in first"; a double press on Save in the organiser page; deadlines now always Dhaka time; very large phone text; emails say they are light.
  New tests: `real-checks` (whole registration, real pages + real database rules), `offline-checks`, `contract_test` (site and database agree on every call).
- 2 Jan 2027: Uri: nobody counted spectators in Season 4. Never write a spectator number; say families and friends came to watch.
