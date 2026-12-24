# Handover: where things stand now

Last updated 24 Dec 2026. Keep this file under 150 lines: what is true today, what is next,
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
  17 Dec). 029 run 18 Dec. Full guardian consent
  (private link to the parent) comes AFTER payments (owner, 17 Dec). Organiser page does not
  show the tick yet.
- Every profile photo goes to "Waiting for you → New photos" (migration 030, 18 Dec). Before,
  only photos of ID-checked players went there; a photo added at sign-up was only seen inside an
  ID check. Organisers can "Ask for a new photo" (in New photos or in a player's look-up): the
  photo is removed and the player's Profile tab asks for a new one. 030 run 18 Dec; waiting for
  her to confirm the player shows in New photos.
- Player stories form saves to `player_stories` (migration 028). Until she runs 028, stories
  still go by email. Ask her if she ran it.
- Emails: GitHub Action `send-emails.yml`, `EMAIL_MODE` = test. Switching to live is pending.
- Rules in the menu (`rulesVisible: true`). Analytics off. No cookies.
- Tests last all passing 14 to 15 Dec: site tests, axe 0 issues, page jumps under 0.05.

- Practice run of Season 5 registration done 23 Dec on a private copy (real migrations, test
  players, phone screen): sign up, ID check, start team, join, pay, confirm, waitlist, release.
  Page fixes are live. Migration 031 (team list shows who is really ready): she ran it 24 Dec
  (her word; it cannot be checked from the cloud session). Security Advisor 24 Dec: 0 errors, 79
  warnings, 7 suggestions. A copy built from the migrations gives the same 7 (tables closed to
  everyone on purpose) and 76 warnings (functions logged-in players may call; every organiser one checks for an organiser).
  The other 3 warnings were not visible in the screenshot: look at them next time.

## Decisions waiting for her (ask one at a time)

From the 23 Dec practice run:

- Under 18 + photo ID only (032), branch `parent-consent`, sample shown 24 Dec, waiting for her yes. Player of 13
  to 17 ticks "my parent agrees" and gives the parent's email in the ID form; the parent gets one email; times kept
  in `parent_notices`; organiser button "The parent does not agree". Under 13 stays closed. ID numbers are no longer
  asked for. Tournament details in emails fill in from the Tournaments tab (`letter()` in `templates.mjs`).
  After her yes, in this order: put only the 032 file on `main`, she runs it, THEN merge the pages (the new ID form
  needs 032), Security Advisor, `EMAIL_MODE` = live. Then ask her about erasing old ID numbers (waiting IDs: full
  number; checked players: last 4 digits and a fingerprint). Turned down before: parent page with a link, phone call.
- Next step to offer (same `letter()` layout): no email tells a captain that a waitlist place is offered (24 hours to pay), a payment was turned
  down, or a place was released. A released team just disappears from the Team tab.
- A payment turned down after the 48 hours are over: the place can be released within minutes, with
  no time to correct the transaction ID. Suggest 24 more hours.

From the 17 Dec rules review (doc: "Obsidian Cup: rules review and new ideas"):

1. bKash: Personal Retail Account (free to receive, Tk 30,000 a day limit) or Merchant account.
   Depends on fee × number of teams paying on one day.
2. Finish the move off Vercel (free plan is for non-commercial use) and buy the domain.

Older open questions:

- Official bKash number. Season 5 dates, venue, fee, slots.
- Season 4 team lists (U19 boys 5 teams, girls open age 6 teams).
- Does Instagram number volleyball seasons 1 to 4 like the site?
- Super Cup (Season 3) boys runner-up: Zenith?
- Rules page: slot order and forfeit timing disagree; no futsal rules yet.
- Switch emails to live.

## Next work, in order

1. Rest of `docs/PERFECTION-PLAN.md`: B2 manual checks (TalkBack, drag alternatives,
   consistent help), B5 design inventory, B6 / section 12 procedures, B1 dry run, email
   capacity, second organiser account.
2. My account plan section 5 leftovers: short empty states, focus on tab change.
3. Payments last: bKash number, Season 5 in Tournaments, Payment Policy 1.2 seed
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
- Two old Dependabot PRs (#1, #2): merge after emails are live, then check the email job runs.
- `css/motion.css` still has the unused `.m-ball` style (the ball was removed 15 Dec).

## Log

- 20 Dec: all site photos gently sharpened into `assets/photos/s/` (full, s/sm, s/xs; new paths so
  caches refresh); srcsets now offer the full size too. Old `photos/*.webp`, `sm/`, `xs/` kept for
  the share-image script; can be removed later. No AI upscaling (would invent detail on players).

- 20 Dec: Volleyball page new layout live (owner said yes): seasons in panels, award tabs per
  category with MVP tile (`js/awards-v2.js` replaces brand.js there), teams fold away, volleyball
  gallery (all non-futsal photos). Her 10 new photos added to Glimpse of us. Heading white-block bug
  in showy mode fixed. Next: offer the same layout for Past seasons and Futsal.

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

- 18 Dec: design review given to her (page by page, vs award-winning sites of any kind). Polish
  live (end of `css/brand.css`): brighter page-top photos on laptops (phones kept darker for
  reading), bigger/lighter small labels, visible season numbers, grain no longer flickers.
  Next: home page sample for a new look (big bright photos, one signature colour, calmer
  headings, her drawings as a feature, less repetition) — sample only, live after her yes.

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

- 22 Dec 2026: Past seasons and Futsal pages now use the Volleyball layout (award tabs and tiles, teams fold away, season jump row on Past seasons, futsal gallery). Her yes on a sample. Open: she will check the set-at-net photo (banner may be from a non-Obsidian event).
