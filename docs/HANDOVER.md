# Handover: where things stand now

Last updated 28 Dec 2026. Keep this file under 150 lines: what is true today, what is next,
what she still has to answer. When something is finished, move its note to `docs/HISTORY.md`.
Rules live in `CLAUDE.md`, `.claude/rules/` and `.ux-profile.md`, not here.

## State today

- Live: https://obsidiancup.vercel.app (Vercel, every push to `main`). Cloudflare Worker copy
  ready at obsidian-cup.obsidiancup-official.workers.dev; the "Workers Builds" check fails on
  every push (old problem, look at it before moving hosts).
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
- Every profile photo goes to "Waiting for you → New photos" (migration 030, 18 Dec). Before,
  only photos of ID-checked players went there; a photo added at sign-up was only seen inside an
  ID check. Organisers can "Ask for a new photo" (in New photos or in a player's look-up): the
  photo is removed and the player's Profile tab asks for a new one. 030 run 18 Dec; waiting for
  her to confirm the player shows in New photos.
- Player stories form saves to `player_stories` (migration 028). 028 has been run (its
  table shows in the 25 Dec Security Advisor list).
- Under 18 + photo ID only: LIVE 25 Dec (032 and 033 run). Player of 13 to 17 ticks "my parent agrees" and gives
  the parent's email in the ID form; the parent gets one email; times in `parent_notices`; organiser button "The
  parent does not agree". Under 13 stays closed. No ID numbers asked for or stored; old ones erased (0, 0, 0).
  Tournament details in emails fill in from the Tournaments tab (`letter()` in `templates.mjs`).
- Emails: GitHub Action `send-emails.yml`, `EMAIL_MODE` = live since 18 Nov (checked in
  the job logs 25 Dec: every run works, last real email sent 14 Dec). No parent email has gone out yet.
- Daily site check (28 Dec, `site-check.yml`): pages, log-in, database and the email job; if something is wrong, one email to
  the organisers' own Gmail. It also keeps GitHub from switching the email job off after 60 quiet days.
- Limits to know (checked 28 Dec): Gmail 500 emails a day, shared by the queue (stops at 300) and confirm/reset emails;
  Supabase rate limits per internet address per 5 minutes, raised 28 Dec (her word): sign-ups and recovery 150, password
  sign-ins 150, confirm links 100. Emails stay at 100 an hour, so at most 100 email sign-ups an hour;
  free Supabase has no backups, 500 MB database, 1 GB files. Breach and lost-phone steps:
  `docs/IF-SOMETHING-GOES-WRONG.md`.
- Reset link (25 Dec): the new-password page also asks for the 6-digit app code, only if the account has two-step login.
- Payment rules (owner, 28 Dec): pay to get a place, no limit on teams, one deadline, another deadline for a team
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
- Late reset email (28 Dec): the email itself took 1 second. The page refused a press made before Cloudflare's check was ready, so nothing was sent. It now waits up to 10 seconds (log in, sign up and reset).
- Rules in the menu (`rulesVisible: true`). Analytics off. No cookies.
- Tests last all passing 14 to 15 Dec: site tests, axe 0 issues, page jumps under 0.05.

- Practice run of Season 5 registration done 23 Dec on a private copy (real migrations, test
  players, phone screen): sign up, ID check, start team, join, pay, confirm, waitlist, release.
  Page fixes are live. Migration 031 (team list shows who is really ready): she ran it 24 Dec
  (her word; it cannot be checked from the cloud session).
  Not in our migrations: `rls_auto_enable` (Supabase's own). The story form is open on purpose, 40 an hour;
  leaked password protection is off.

- **Opening registration:** set `registrationOpen: true` and `foundingUntil: "<that day>"` in `js/config.js` at the same
  time as "Open for registration" on the organiser page. Then Register shows in the menu, and the home page and
  `pages/register.html` say it is open and link to My account → Team. Off until then. Test: `quality-checks.js`.

- Late payments (owner, 28 Dec): after the deadline a team can pay any day, 100 taka per day, until the end of the day
  3 days before the first day; then no payment. **Migration 037: waiting for her to run it.** It also registers Payment Policy
  1.3 (live file `legal/en/payment-1.3.md`), adds 5 indexes, closes 5 trigger functions and lets organisers take back a payment marked as received by mistake (`admin_undo_payment`), and deletes
  copies of emails after 6 months (nightly, `oc-delete-old-emails`). After it the Advisor shows
  about 78 warnings instead of 87. `late_days` is no longer used; late charge 0 = no late payments; the form takes whole
  days (23:59:59 Dhaka); no team deadline can be later than that last day; a wrong transaction ID can still be
  corrected for 24 hours, never past the first day. A tournament needs a first day before it can open.
  A late team joins the published list when confirmed and is locked at once (`rules3-15`).

## Decisions waiting for her (ask one at a time)

- Nothing on late payments any more. Match dates, venue, deadline and bKash number: see older open questions.

From the 17 Dec rules review (doc: "Obsidian Cup: rules review and new ideas"):

1. bKash: Personal Retail Account (free to receive, Tk 30,000 a day limit) or Merchant account.
   Depends on fee × number of teams paying on one day.
2. Finish the move off Vercel (free plan is for non-commercial use) and buy the domain.

Safety, in this order (28 Dec): backup file and recovery codes; second organiser; named adult for child safety; first aid person and
hospital for match day; should a parent answer yes before the ID check (today the player says it, the parent can say no)?

Older open questions:

- Official bKash number. Season 5 dates, venue, payment deadline.
- Season 4 team lists (U19 boys 5 teams, girls open age 6 teams).
- Does Instagram number volleyball seasons 1 to 4 like the site?
- Super Cup (Season 3) boys runner-up: Zenith?
- Rules page: slot order and forfeit timing disagree; no futsal rules yet.

## Next work, in order

1. Rest of `docs/PERFECTION-PLAN.md`: B2 manual checks (TalkBack, drag alternatives,
   consistent help), B5 design inventory, B6 / section 12 procedures, B1 dry run, email
   capacity, second organiser account.
2. My account plan section 5 leftovers: short empty states, focus on tab change.
3. Payments last: bKash number, Season 5 in Tournaments, Payment Policy 1.3 seed
   (`supabase/seed/legal_documents.sql`).

## Bangla for her to read

Claude drafts she has not checked yet: 28 Dec (delete* account box, unfinished*, missing*, signupName, errName, errCaptchaLoad,
errExists, errEmailNotAllowed, levelNeed, codeNeedOk, laterIntro, laterIdWhy, privId, checkId, ppBIdHow, faq-13, 15, 30, 31,
regopen-1 to 3, acct.inApp*, retry*, slowNote, errDown, linkCancelled, rules3-01, story form messages), under-18 tick (acct.pa*, under18, idUnder18, laterGuardianWhy, checkGuardianOk), photo ID (idPhotoHint, idDone, aqSame, aqEverify*, rules3-12) and the parent email (`scripts/email/templates.mjs`), home new look (home-v2-01..06), acct.aqPhotoHint, aqAskNew, aqAskNewConfirm, aqAskedNew, photoRedo (030), Home "Season 5 so far" steps (gStep*, gNextBody2),
My account Home / Trophy room / Next steps (secHome, secTrophies), privPhoto, aboutPartnerAsk,
stories-25/26, acct.aqStor*, registration-day posts in `docs/REGISTRATION-DAY-PLAN.md`.

## Things that expire

- Email job key in Supabase Vault (`github_email_job_token`): 29 Nov 2027.
- `/.well-known/security.txt` date: renew before 1 Nov 2027.
- The domain, once bought: yearly.

## Known small issues

- Hero photo: no bigger original exists (she sent all she has, 18 Dec). Live copy is gently
  sharpened (`hero-spike-v2.jpg`, `-tall-v2.jpg`). The .webp copies (share images only) are unsharpened.
- Privacy Notice 1.5 (ID photos, parent email, coach, stories; Bangla copy in `legal/bn/`) is written, NOT live. After Nur runs
  the seed: `privacy: '1.5'` in `js/oc-accounts.js`, and the version in `fake-supabase.js` and `account-flows.js`. Never before.
- `pages/fixtures.html` with `tournamentActive: true` shows only a heading from `js/config.js` (still Season 4,
  English only), no match list. Needs the Season 5 dates first.
- Team, category and payment problems found while reading the code on 28 Dec are with the registration thread.

## Log

- 28 Dec, safety: `docs/IF-SOMETHING-GOES-WRONG.md` (worry about a child, data leak, lost phone, fake payment, backups). Full
  backup now holds teams, payments and events too (new table = add it to `BACKUP_TABLES` in `js/admin.js`). An ID photo that
  could not be deleted shows a button. Google Analytics addresses are out of the security policy while it is off.
- 28 Dec: banner photos, Nur's decision, do not swap again: volleyball stays the ORIGINAL `set-at-net.webp` (the enhanced
  one redrew faces and is removed); girls' futsal uses Nur's enhanced `futsal-team-2.webp` (original kept beside it).
  Volleyball page banner: enhanced `block-at-net-2.webp`, with the original pixels on the hitter's name and sleeve; the
  blocker's shirt and the faces at the right edge are redrawn (Nur told). Huddle: enhanced `huddle-2.webp`; the tool had rewritten the lettering on two shirts and the banner
  behind the net, so those three spots are the original photo's own pixels. Check every enhanced photo for changed
  names and numbers before using it.
- 20 Dec: all public pages now in the new style (owner said yes): `css/pages-v2.css`. Volleyball
  header photo is her new `block-at-net.webp`. Account, organiser and legal pages unchanged.

