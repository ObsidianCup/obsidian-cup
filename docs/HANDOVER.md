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
- Reset link (25 Dec): the new-password page also asks for the 6-digit app code, only if the account has two-step login.
- Payment rules (owner, 28 Dec): pay to get a place, no limit on teams, one deadline, another deadline for a team
  that asks, 100 taka per late day, reminder to captain and vice captain a day before. Live: she ran 034
  on 28 Dec (her word; it cannot be checked from the cloud session). Security Advisor: 034 adds functions
  logged-in players may call (`my_team_terms`, `admin_team_terms`, `admin_set_team_deadline`, `captain_set_vice`),
  so expect 85 warnings, not 81.
- Last gaps in registration (28 Dec): **migration 035 waits for her to run it**. A category with teams cannot be removed
  (and can be edited); a captain can withdraw an unpaid team, organisers any team; the first "not found" gives 24 hours
  at the price of the day it was sent (once per team); a confirmed team can change players until 5 days before; invoice
  email when a payment is received. A tournament opens only with fee, deadline, bKash number and a category. 035 adds
  `withdraw_team`: 86 warnings. Injury swaps in the last 5 days: no button, organisers have no page for it yet. `events.pay_by / late_fee_per_day / late_days`; `teams.slot_held_until`
  is now one team's own deadline; `pay_hours` and the late price are no longer used. Emails: `teamLetter`. 034 also frees
  players and team name after a release. A tournament cannot be opened without a deadline.
- Late reset email (28 Dec): the email itself took 1 second. The page refused a press made before Cloudflare's check was ready, so nothing was sent. It now waits up to 10 seconds (log in, sign up and reset).
- Rules in the menu (`rulesVisible: true`). Analytics off. No cookies.
- Tests last all passing 14 to 15 Dec: site tests, axe 0 issues, page jumps under 0.05.

- Practice run of Season 5 registration done 23 Dec on a private copy (real migrations, test
  players, phone screen): sign up, ID check, start team, join, pay, confirm, waitlist, release.
  Page fixes are live. Migration 031 (team list shows who is really ready): she ran it 24 Dec
  (her word; it cannot be checked from the cloud session). Security Advisor 25 Dec, after 032: 81
  warnings, full list compared by name with the migrations, nothing open. 78 are functions logged-in players may
  call (organiser ones check for an organiser) or trigger functions nobody can call directly; the other 3:
  `rls_auto_enable` (not in our migrations, Supabase's own), the story form (open on purpose, 40 an hour) and
  leaked password protection (off). More than 81, or a new name, means look again.

## Decisions waiting for her (ask one at a time)

- **How many days late can a team still pay before its place is gone?** Asked 28 Dec in the project chat. It is a
  box in the tournament form (`late_days`), no code change. Once known: write Payment Policy 1.3 (1.2 still says
  48 hours, waitlist, late price; captains do not see it yet) and add the number to the Rules page.

From the 17 Dec rules review (doc: "Obsidian Cup: rules review and new ideas"):

1. bKash: Personal Retail Account (free to receive, Tk 30,000 a day limit) or Merchant account.
   Depends on fee × number of teams paying on one day.
2. Finish the move off Vercel (free plan is for non-commercial use) and buy the domain.

Older open questions:

- Official bKash number. Season 5 dates, venue, fee, payment deadline.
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

Claude drafts she has not checked yet: under-18 tick (acct.pa*, under18, idUnder18, laterGuardianWhy, checkGuardianOk), photo ID (idPhotoHint, idDone, aqSame, aqEverify*, rules3-12) and the parent email (`scripts/email/templates.mjs`), home new look (home-v2-01..06), acct.aqPhotoHint, aqAskNew, aqAskNewConfirm, aqAskedNew, photoRedo (030), Home "Season 5 so far" steps (gStep*, gNextBody2),
My account Home / Trophy room / Next steps (secHome, secTrophies), privPhoto, aboutPartnerAsk,
stories-25/26, acct.aqStor*, registration-day posts in `docs/REGISTRATION-DAY-PLAN.md`.

## Things that expire

- Email job key in Supabase Vault (`github_email_job_token`): 29 Nov 2027.
- `/.well-known/security.txt` date: renew before 1 Nov 2027.
- The domain, once bought: yearly.

## Known small issues

- Hero photo: no bigger original exists (she sent all she has, 18 Dec). Live copy is gently
  sharpened (`hero-spike-v2.jpg`, `-tall-v2.jpg`). The .webp copies (share images only) are unsharpened.
- Two old Dependabot PRs (#1, #2): merge, then check the email job runs.
- `css/motion.css` still has the unused `.m-ball` style (the ball was removed 15 Dec).

## Log

- 28 Dec: practice run again, now with an under-18 player: sign up to confirmed works. Pages: a paid team is
  confirmed as soon as the last ID is approved (was: hourly) and no longer says "pay the entry fee"; signing
  up in Bangla sets emails to Bangla. Tests: database 453, emails 93, site checks pass. Bangla drafts for
  her: acct.tmReleased, tmRdSoon and the captain emails (`teamLetter` in `templates.mjs`),
  tmPayBy*, tmLate, tmVice*, tmErrPayOver, evPayBy to evErrCaptain, reg3-15, rules-17.
- 25 Dec: log in, sign up, reset and agreement messages now show right above the button (`formMsg` in
  `js/account.js`; #authMsg at the top is only for notices). Test: `login-error-checks.js`.

- 20 Dec: all public pages now in the new style (owner said yes): `css/pages-v2.css`. Volleyball
  header photo is her new `block-at-net.webp`. Account, organiser and legal pages unchanged.

- 20 Dec: she found the gold cheap and the film photos stretched. Fixed the stretch (object-fit
  lived in home.css), photo wall back, three-palette study, she chose Obsidian ice: home is ice now.
  Next: sample of the other pages in the new home style (bright photo headers, no faint drawings
  over photos, calmer headings, less repetition).

- 18 Dec: NEW HOME LOOK LIVE (owner said yes after two samples): warm gold palette, see
  `.ux-profile.md` "Home page, warm gold". `css/home-v2.css`; home.css, page-home.js and hero.js no
  longer load on the home page. Volleyball panel uses her new photo `set-at-net.webp`. New Bangla
  lines home-v2-01..06 (Claude drafts, for her to read). Next: offer the warm look for other pages.

- 18 Dec: profile photo fix (030): every photo waits for an organiser; "Ask for a new photo".
  Tests: database 355 pass, admin-checks and account-flows all ok.
- 17 Dec: rules review. Design rule decided (small fixes live, new looks sample first).
  Rule files rewritten to Anthropic's CLAUDE.md guide: short `CLAUDE.md`, topic rules in
  `.claude/rules/` (bangla, design, database), old handover moved to `docs/HISTORY.md`,
  outdated lines fixed in `.ux-profile.md`, legal texts and README.
- 17 Dec: guardian consent decided: full flow after payments; parent tick now (029). She must
  run 029. Tests: database 341 pass, signup-checks 14 ok, account-flows 0 fail.
- 18 Dec: bKash account type: decide later (with payments). Under-18 players keep full names on
  public pages (owner); no school or contact details next to them.

- 23 Dec: practice run fixes (`js/account.js`, `js/account-team.js`): coming back from another app no
  longer reloads the account and empties the details form; a team link survives sign-up (kept 7 days
  in localStorage, the confirmation email opens a new tab); the ID form opens right after the photo is
  saved; no pay form without a bKash number; clearer words for players and after paying.
  Tests: database 357 pass, team, sign-up and account checks pass. Bangla drafts for her to read:
  tmJoinLogin, tmPlaceLeft, tmRdCaptainPays.

- 22 Dec 2026: Past seasons and Futsal pages now use the Volleyball layout (award tabs and tiles, teams fold away, season jump row on Past seasons, futsal gallery). Her yes on a sample. The set-at-net photo is from Obsidian Cup (owner, 25 Dec 2026), so it stays. Do not ask again.
