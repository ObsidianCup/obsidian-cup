# Obsidian Cup — history (old handover notes)

Moved here from docs/HANDOVER.md on 17 Dec 2026. These are dated notes, newest first, and some
are out of date (for example "public pages are square", "teams not built", "Bangla on hold").
When a note here disagrees with CLAUDE.md, .claude/rules/ or docs/HANDOVER.md, those win.
Use this file only to look up why something was decided.

Last updated 28 Nov 2026 (Helsinki time). Attach this file to a new chat,
or say: "read docs/HANDOVER.md in ObsidianCup/obsidian-cup and continue".

## How to start the new chat

1. Attach the GitHub repo **ObsidianCup/obsidian-cup** (push access) and clone it
   with history (`--depth=1000`; a shallow clone breaks merges).
2. Read, in this order: `CLAUDE.md`, `.ux-profile.md`, this file,
   `docs/SECURITY.md`, `supabase/README.md`, `docs/PLAYER-ACCOUNTS-PLAN.md`
   (decisions table), `docs/REGISTRATION-WHAT-IF-AUDIT.md`, `docs/MOVING-HOSTS.md`.
3. Work on `main` (live). Keep `redesign` level with `main` after every push:
   `git push origin main && git push origin main:redesign`.
4. `main` is protected by the "Protect main" ruleset: no force push, no deletion.
   Normal pushes work.

## 7 Dec 2026

- Owner ran migration 027. Perfection plan started; she will give the official bKash number later (B8 q1 still open).
- Batch A part 1 (hidden fixes) LIVE 7 Dec, her yes + "live when done". Page jumps: Legal 0.57-0.71 -> under 0.1
  (room kept for the document, title shown at once from `TITLES` in js/page-legal.js, text column fixed);
  Home in Bangla on phones 0.32 -> 0.08 and About 0.11 -> 0.02 (js/components.js now puts the menu, footer
  and language in place as soon as it runs, and once more on DOMContentLoaded). Season rail labels 12px and
  brighter (#7f8a8d, contrast 5.3:1). axe (WCAG 2.2 AA + best practice) 0 issues on 14 pages, EN laptop + BN
  phone; Past seasons already had its <main>. Site tests all pass; database/email untouched, not re-run.
  Left as is on purpose: 9px film-edge numbers and 5px pattern digits on My account (decorative, aria-hidden).
  Next in the plan: rest of batch A (B2 manual checks), then batch B (menu bar, profile picture, footer).
  She said she is done for this week (7 Dec).
- Note: the Cloudflare "Workers Builds" check fails on every push (already before 7 Dec); Vercel (live) deploys fine.
  Look at it before moving hosts.

## 14 Dec 2026

- Owner: "u can proceed". Batch A part 2 (speed, hidden) LIVE 14 Dec:
  - `js/lang-site.js` (229 KB Bangla list) is no longer a script tag on the pages. `js/lang.js` loads it:
    for a visitor who saved Bangla with document.write right after lang.js (same order as before);
    on switching to Bangla with `ocLoadBn()` first (setLanguage waits for it, merges OC_SITE_BN_ACCT).
    English visitors never download it. `build_bn.py` is unchanged.
  - Home photos: phone copies in `assets/photos/xs/` (680px, from sm/), `srcset`/`sizes` on every sm/ image
    in index.html. Home on a phone (EN) 2.1 MB -> 1.6 MB. Hero photo left as is (the .webp copies differ
    from the graded .jpg; ask her before swapping).
  - Bangla home on phones still jumps (0.27 -> about 0.16, goal < 0.1): `html.oc-bn-wait` (set in
    js/motion-boot.js, removed by setLanguage once the Noto Bengali font is in, CSS shows anyway after
    2.5 s) hides the opening words until Bangla is in. What is left comes from the hero section changing
    height (photo/overlay); not solved yet.
  - The 7 Dec work was merged with branch claude/eloquent-galileo-uhqzpe on 8 Dec (menu underline in CSS).
- Still waiting for her: the official bKash number.
- 14 Dec (later): she said do "all the other things we planned too". LIVE: smooth tilt on the holographic
  player card and the ID card (`makeTilt` in js/account-card.js: box measured once, eased per frame, eases
  back; finger tilts only after resting 200 ms; phone tilt smoothed, recentres slowly, ~30 updates/s; no CSS
  transform transition while tilting). Test: `scripts/site-tests/tilt-checks.js`. Footer links 44px tall on
  phones. Registration-day plan: `docs/REGISTRATION-DAY-PLAN.md` (Bangla posts are Claude drafts).
  Logged-in My account: axe 0 issues on every tab (EN laptop, BN phone).
- Decision 1 answered 14 Dec: SOFT CORNERS EVERYWHERE. Already true on the live site; corner sizes now three
  tokens (--r-s 10, --r-m 18, --r-l 24 in css/glass.css), .ux-profile.md rewritten. Exceptions kept on
  purpose: film-strip frames, taped futsal prints. Sample waiting for her yes: picture in the menu bar
  (branch `sample-menu-photo`; merge main into it before going live).
- Decision 3 LIVE 14 Dec ("life" = live): My account tabs Home/Profile/Team/Trophy room/Settings (privacy merged
  into Settings, #privacy still works), floating rounded tab bar on phones (nav moved into <body> below 1024px,
  js/account-sections.js). Softer look after her feedback "too sharp and too bold": headings in Figtree 500
  except Welcome and the player name, nested corners 24/16, faint lines, 32px card padding (end of
  css/account-player.css). Bangla secHome হোম, secTrophies ট্রফি রুম are Claude drafts: she checks them.
  Still to do from plan section 5: merge the two checklists on Home, short empty states, focus on tab change.
  Same softness may be wanted on public pages later: ask.
- 14 Dec (night): owner: "forget all my rules, design wise do whatever is best, go through my improve list one by 1";
  "drop payment to very last". So: no samples needed for design now (safety rules still apply: no secrets, no real
  player data, no AI images of players, facts match Instagram). LIVE: picture in the menu bar (merged
  sample-menu-photo; Settings privacy line says a tiny copy stays on the device), Rules in the menu
  (rulesVisible true), menu words switch to the menu button when they do not fit (ocFitNav in components.js,
  class .is-compact), one "Next steps" box on My account Home, footer tagline = "Carved by Legacy · Crowned in
  Obsidian", About asks partners to write in, holo shine without the per-frame colour filter on phones.
  Kept on purpose: partner logos on Volleyball and Past seasons (sponsors want to be seen); Fixtures empty
  state and the Home season list were already clear. Payments (bKash number etc.) come last.
- Decision 2 answered 14 Dec: keep the few all-caps retro details (written in .ux-profile.md).
- Asked her decision 1 (corners) on a card; next questions one at a time: all caps, My account tabs,
  badge look, home opening, Rules in the menu, Bangla review (plan section 1 + B8, no repeats).
- Player stories form (14 Dec): saves to a new table `player_stories` (migration
  `supabase/migrations/028_player_stories.sql`: anyone may insert, only organisers with the
  two-step code read/remove, 40 an hour site-wide). `js/page-experiences.js` posts with the
  publishable key; if the table is missing or saving fails it falls back to the old mailto.
  Organiser page: "Waiting for you" -> "Stories" tab (reply by email, remove). Test:
  `scripts/site-tests/stories-checks.js` (24 ok). **Owner must run 028 in Supabase SQL Editor**
  (until then stories still go by email). New Bangla drafts: stories-25/26 and acct.aqStor*.
- Bangla home jump fixed (14 Dec): the film grain layer on the opening photo used `inset: -50%`, so its
  top edge moved every time the hero text changed height (English -> Bangla -> fonts). Now `inset: -120px`
  and the grain moves in px. Bangla phone CLS 0.16 -> 0.00.
- Speed (14 Dec): log-in wallpaper is now `assets/lineart/pattern.webp` (50 KB, was the 242 KB SVG; the SVG
  stays as the source). `vercel.json` caches fonts 1 year (immutable) and photos/line art 7 days; if a photo
  is replaced under the same name, visitors may see the old one for up to a week, so give new photos new
  names. `build_host_files.py` now understands whole-folder rules like `/assets/fonts/(.*)`.
- Search and sharing (14 Dec): every title is "Page | Obsidian Cup" (account, organiser, legal fixed;
  share titles match page titles). Share previews added to My account and Legal; og:site_name and locales on all
  pages. Structured data (WebPage/AboutPage + breadcrumbs) on About, Rules, Register, Fixtures, Player stories.
- Bangla page jumps (14 Dec): `html.oc-bn-wait #main` stays hidden until the Bangla text and font are in
  (lang.js removes the class; motion-boot.js removes it after 2.5 s at the latest). Bangla phone CLS is 0.000 on
  all 10 public pages (Rules was 0.18). Season numbers on Volleyball checked: not clipped.
- Accessibility check (14 Dec, last item of the night): no text under 12px on 12 pages (EN+BN, 390px); axe
  colour contrast 0 issues; password fields allow paste and password managers; keyboard focus is never hidden
  under the menu bar (About, Questions, Home). One thing to look at: on Home at 1280px, tabbing to the photo
  gallery's "Next photo" button can leave it below the screen (the pinned gallery does not scroll it into view).
- Home "Every season" list (14 Dec late, owner screenshot): "Results" slid 4px on hover and was cut off; rows
  now have 12px room on the right. A hover test over every link on the 10 public pages found no other cut-offs.
- Page jumps re-measured 15 Dec on all public pages, EN at 1280 and 390: all under 0.05 except Legal on phones
  (0.11, varied by run). Fixed: legal page hidden until its title is set, contents box kept in place (closed on
  phones, opened by JS on wide screens), grid `align-content: start`. Legal now 0.000 in 6 runs.
- 15 Dec: home "Next up" box now on a solid dark rounded panel at every width (was phones only), so it reads
  over the jumping player on laptops (plan section 7).
- 15 Dec, owner: rethink the "Next up" box (yellow dot + spike animation "not that great"; "forget my design
  rules"). Removed the amber dot, the spike/rings animation (js/motion.js arc(), css/motion.css m-spike/m-ring)
  and the duplicate "Create your player account" link (the hero already has that button). Added a 3-part
  progress bar "Season 5 so far": Player accounts open (done), Team registration (next), Match days
  (index.html .g-season-steps, css/home.css, keys gStep* + gNextBody2 in js/lang.js with Bangla drafts).
  "Next up" label is now an outlined pill. Update the steps as the season moves on.
- Owner stopped here 14 Dec ("stop after this"). LEFT TO DO, in order:
  1. (Done 14 Dec late: gallery buttons scroll into view on keyboard focus, js/film.js.)
  2. Rest of docs/PERFECTION-PLAN.md: B2 manual checks (TalkBack pass, drag alternatives, consistent help),
     B3.5 My account JS size (libphonenumber lazy-load judged risky), B4 Bangla read-through by owner
     (new drafts: Home/Trophy room/Next steps, privPhoto, aboutPartnerAsk, stories-25/26, acct.aqStor*,
     registration-day posts), B5 design inventory, B6/section 12 procedures, B1 dry run, email capacity,
     second organiser account, things that expire.
  3. PAYMENTS LAST: official bKash number (owner), Season 5 set up in Tournaments, Payment Policy 1.2 seed
     (`supabase/seed/legal_documents.sql`).

## Next week (from 7 Dec 2026): run docs/PERFECTION-PLAN.md

The owner asked (2 Dec) for one big quality pass. `docs/PERFECTION-PLAN.md` holds two reviews
merged: Part A (design, menu bar, profile picture, My account tabs, badges, holographic card,
pages, WCAG 2.2, speed, search, processes) and Part B (must-fix before registration, page jumps,
season procedures, test gate). Follow its merged run order; test gate after each batch; ask her
questions one at a time without repeats.

## Update 2 Dec 2026

- **Migration 027 (levels): run by the owner 7 Dec 2026.** New rule (owner, 2 Dec): only the main
  national team and service teams are not allowed (2-year return after leaving); Premier, First,
  Second Division, leagues abroad and age-group national teams are district level. Old answers
  that may mean something else are unlocked once so those players answer the new questions.
  Rules page, level questions, organiser view and tests updated (database 337 pass).

- Live 2 Dec: film-strip Glimpse of us, badge stamps you tap to flip (`js/oc-stamps.js`),
  First tournament badge removed, wording fixes, menu links centred, smaller stamps,
  text no longer cut at the top, "Find your game", badge counter fix.

## Update 1 Dec 2026: teams and payments are live

- Migration **026** run by the owner (1 Dec). Live: My account -> Team (start a team,
  join link, squad, bKash transaction ID), organiser page -> Payments tab and
  Tournaments section (`js/admin-events.js`). Tests: `scripts/site-tests/team-checks.js`,
  `events-checks.js`. Still to ask her: did she run 023, 024, 025?
- Next from `docs/NEXT-BUILD-PLAN.md`: automated emails (wording first), fixtures and
  scores, results into profiles. She still has to choose ONE official bKash number and
  set up Season 5 in Tournaments.

## Start here (30 Nov 2026)

Live: https://obsidiancup.vercel.app (Vercel; Cloudflare Worker copy ready, see "Hosting").
Admin: https://obsidiancup.vercel.app/pages/admin.html

**Next steps the owner has asked for / agreed:**
1. **Domain**: she buys it on Cloudflare (guide her step by step BEFORE she pays), then
   `python3 scripts/move_site.py https://DOMAIN` + part 3 of `docs/MOVING-HOSTS.md`.
   Then remake the Instagram teaser with the new address (project in the session
   scratchpad is gone; rebuild with HyperFrames from site screenshots if asked).
2. **Check with her**: does phone scrolling feel smooth now? does the live card work at
   the gate? is the Bangla right? (Claude wrote most Bangla; she should read it once.)
3. Ideas she has not chosen yet: holographic tilt on the player card, scoreboard
   number roll, season timeline, sketches drawing themselves, Season 5 countdown.
4. Built-later list (wait for "go"): teams, parent consent, bKash payment.

**State today:**
- Public pages: square, open "bold sports" look (`css/brand.css`, body class `br`).
  My account keeps ROUNDED cards and a round profile picture.
- Sign-up flow: account -> agreements -> sports -> REQUIRED step (name, DOB, gender,
  phone, level, school or college; under-13 only name/DOB/gender) -> account.
- Emails: Bangla versions exist; the database starts the email job within a minute
  (migration 018, GitHub key in Supabase Vault `github_email_job_token`,
  **expires 29 Nov 2027**).
- Migrations run by her: 001-018 (017 school/college/clubs, 018 email kick).
- Tests: account-flows 63, more-checks 11, signup-checks, motion-checks (10 pages),
  database 231, email 38. Accessibility scan (axe) 0 issues. Audit report:
  `docs/audit/obsidian-cup-site-audit-2026-11-29.pdf` (grade A-).
- Two futsal photos were removed at her request (one player does not want to be
  shown). They remain in git history; only rewrite history if she asks (blocked by
  the "Protect main" ruleset).
- Rules learned: never guess a person's gender from a photo; keep "Girls' futsal"
  wording (not "girls only"); volleyball is the hero sport; no captions in Glimpse.

## 30 Nov (night): age and level system LIVE (019 run by her 30 Nov)

Owner: "put live everything together once we are done deciding". Work is on branch
`claude/eloquent-galileo-uhqzpe` (also has the MVP glow fix); main is unchanged.
Plan and every decision: `docs/NEXT-BUILD-PLAN.md` (sections 1-8).
- Rules page: eligibility, levels, who plays where, ID check, complaints, ineligible players (EN+BN).
- Migration **019** (`019_levels_id_check_history.sql`, she has NOT run it): levels from the
  player's answers (amateur / district / not_allowed; organisers' level only counts if higher),
  BKSP current students out of youth categories, girls categories amateur only (unless the
  category allows district), bans, ID check (id_submissions + private bucket `id-docs`,
  number deleted after the check, sha256 fingerprint with a secret pepper: one ID one
  account), name/DOB/gender/photo locked after the check, teams can only be confirmed when
  every player is checked, approved and eligible, past seasons/teams/awards (generated from
  the site by `scripts/build_history_seed.py`), claims with organiser approval, one winner
  per award. Old self-chosen levels moved to `old_level`.
- My account: level questions step, "played before" step, Your Obsidian story card, ID check
  form, photo change after check needs approval. Organiser page: Waiting for you queues.
- Tests: database 308, email 39, account-flows 111, admin-checks 18, more-checks 11, signup 10.
- LIVE 30 Nov: she ran 019, then main + redesign pushed (449238b). Also live: MVP glow fix,
  soft corners everywhere (her choice A), girls' futsal wording, animations (sketches draw in,
  numbers count up, headline rises, page fades), holo player card (no gold: her wish), full-screen
  ID card, Save my card image, Honours as a big-number list, OG/Veteran/Founding badges.
- 30 Nov (late): Register page rewritten for the website-only flow (new style), 404 page redesigned,
  share images per page (assets/og/, remake with node scripts/build_share_images.js), game-style
  player card + real-ID-shaped full-screen card with gyroscope tilt, slower scoreboard numbers.
  Full report on privacy, money and automation given in chat; system plan in NEXT-BUILD-PLAN section 9.
- Planned, not built: happy birthday emails (wording first), "What is Obsidian Cup?" reel
  (after the domain), Season 4 team lists still missing (U19 boys, girls open age).
- Migrations run by her: 001-022. Waiting for her: 023 (Season 4 girls open-age teams). Season 4 = 17 teams (5 U19 boys, 6 boys open, 6 girls incl. 2C00L4SCH00L, from her notebook); all seasons = 48 teams. Waiting for her: 024 (sixth girls team), 025 (two categories per event, one team per category; Silhouette spelling). Team spelling now Silhouette (her notebook). Rules: volleyball match format, futsal rules, graded conduct LIVE 30 Nov.
- Notion export (30 Nov): Season 4 girls roster is a copy of Season 3; U19 boys roster empty. Season 4 girls and U19 team names still needed from her. Never copy roster contact details.

## Earlier: design went live (28 Nov, evening)

Owner said build the design for the WHOLE site, screenshots only (no recordings), then
"confirm it in the main and run it" (= put it live). Live now:
- `css/brand.css` on every public page (body class `br`): huge headings, big numbers
  row on the home photo (5 tournaments, 48 teams, 575+ players, 2 sports), champion
  tiles with her drawings (jump / set / dig), two big sport panels (replaced the
  Volleyball/Futsal tabs; `more-checks.js` updated), big season numbers, photo band
  "Were you there?", photo headers on Volleyball, Past seasons, About, Player stories;
  drawing headers on Futsal, Questions, Rules, Fixtures. Individual awards are cards
  with the right drawing (setter=set, receiver=dig, spiker=jump, MVP=all three).
  Cards are slightly see-through and glow in Ice on hover/touch (her wish).
- My account: `css/account-player.css` + `js/account-player.js`: side menu with icons
  (from the Google sample), big player card (drawing as background, away from the
  photo), "Your numbers" tiles, badges (Player account, Profile complete, Face on
  the card, ID checked; First tournament removed 2 Dec 2026, owner) worked out from the page, never invented.
- Fixed a live bug: card said "Jersey" without the number (`cardJersey` was defined
  twice in `js/oc-accounts.js`).
- New account texts have empty Bangla (keys `pp*` in OC_TEXT).
- Later the same evening (her feedback): the floating stone shapes behind every page are
  GONE (she said they didn't match). Background is now deep black, a fine grain
  (`body.br::after`, `body.pp::after`) and a soft light at the top. The "Were you there?"
  photo was blurry (file only 827 wide): now a collage of 4 sharp photos.
- Night update: every straight line fades at its ends (`--fade-line` border-image), soft
  gradients on big headings and sections, "Glimpse of us" = huge fading heading with no
  counter, arrows under the photos; "Were you there?" = slowly moving, tilted photo wall
  that fades out at the edges (`.br-wall`, duplicated by js/page-home.js); "Amateur" fits
  its tile. Futsal photos added (`futsal-*.webp`): Futsal page header + strip of 4, home
  Futsal panel, photo wall.
- 29 Nov (00:30): opening screen fixed (headline smaller, beside the spiker; buttons,
  Next up and numbers on the first screen). Individual awards are now one row per award
  (`js/brand.js` rebuilds them from the page's columns; drawing shown once per row).
  Photo wall no longer stops under the pointer. Login wallpaper = her sketches spread
  evenly (`assets/lineart/pattern.svg`, built from her six drawings). Small polish:
  balanced headings, selection colour, button lift, smooth scrolling, dark scrollbar.
- 29 Nov (01:00): Futsal Season 1 = five girls teams: FC Bambarballers, Ravens, Team 01,
  Thaelor (spelled without s, her answer), Vortex. Champions Thaelor, runners-up Team 01.
  Girls only on purpose ("Why girls only" section on the Futsal page). El Capitano photo
  = Futsal header; gallery of 8 futsal photos. Names removed from About and FAQ ("run by a
  small team of people who are passionate about sports"); Bangla for those two lines
  written by Claude, ask her to check. Photo wall no longer tilted. Profile tab texts
  aligned with the rows on laptops.
- 29 Nov: migration 017 (school, college, clubs up to 5; under-13 guard; school_club copied
  into school). Profile has School / College or university / Clubs (one box per club).
  Profile boxes are never rewritten while focused. Bangla versions of all 5 queue emails
  (scripts/email/templates.mjs, Bangla dates). Tests: 226 database, 38 email.
  017 run by her 29 Nov; live the same day.
- 29 Nov: migration 018 (emails within a minute: database starts the GitHub email job
  via pg_net on queue insert and on email confirmation, 10-min pg_cron backup). Needs her
  GitHub fine-grained token in Supabase Vault as `github_email_job_token` (steps in
  supabase/README.md 6j). DONE 29 Nov, tested (run 107 started by the database).
  GitHub key "Supabase email start" EXPIRES 29 Nov 2027: renew before then (new key,
  same Vault name github_email_job_token).
- 29 Nov (evening): SQUARE design everywhere (no rounded corners; glass.css,
  brand.css, account-player.css), fewer boxes (fading lines), Glimpse of us: depth blur,
  slow zoom, floor reflection, mouse drag, flick = several photos, bare long arrows, NO
  captions (she said no). Futsal photos = taped vintage prints (.br-mosaic). Background
  gradients drift with scroll (body.br::before, scroll-driven). Header slides away on
  scroll down (components.js). Audit fixes: phone Log in name, lighter home photos
  (assets/photos/sm/), FAQ + SportsEvent structured data.
- 29 Nov (night): My account keeps ROUNDED cards and a round profile picture (square is
  public pages only). Player card = ID only; photo controls moved to Profile ->
  "Profile picture" section (account-player.js). Removed two futsal photos at her request
  (futsal-potm-3 = player who does not want to be shown, futsal-captain); files deleted.
  They are still in git history (public repo); removing from history needs a rewrite,
  which the "Protect main" ruleset blocks; ask her before doing anything about that.
- 29 Nov (late): Bangla pass over the whole site. All lines follow BANGLA-VOICE.md now
  (আসর not সিজন, no pronouns, no সমূহ/এটি, no em dash, names in English letters). Fixed
  two Bangla lines that said something different from the English (FAQ seasons used
  OVC/OVASC/OVSC with wrong numbers; registration described the old Captain/Join Code).
  54 new lines (site29-NN in docs/translation), 80 account lines rewritten. Numbers in
  <b> now get Bangla digits (lang.js targets include b). Player stories dropdown English
  fixed (Super Cup = Season 3, All Stars = Season 2). Tagline kept in English on purpose.
  Ask her to read the Bangla once (Claude wrote it).
- 30 Nov: REQUIRED step "Almost there" (data-view="required", js/account.js
  needsRequired/fillRequired/wireRequired) after sports: full name, DOB, gender, phone,
  level (once), school or college. Existing incomplete accounts get it on next visit.
  Under-13 without guardian consent: only name, DOB, gender (DB refuses the rest).
  Live card: polls site_settings every 20 s; whole card glows in today's colour with a
  spinning ring around the photo (account-player.css .is-live). Phone scrolling: no
  full-screen grain/blend, no scroll-driven background, no reflections/filters/parallax
  on touch screens; photo wall only moves when on screen. Tests updated (63 account).
- (old) Futsal photos: she sent 5 in chat, but they never arrived as files. Ask her to attach
  them as files. Plan: "El Capitano 43" back view = Futsal page header, team photos in
  the home Futsal panel. The player with the POTM (player of the match) award is a girl from
  Futsal Season 1 (`futsal-potm.webp`). Never guess gender from a photo. Upscale if needed before use.
- Not done: home page Bangla for the new lines (stats row, sport panels), animations
  beyond hover (she said screenshots are enough for now). Ask her what she thinks.

## Earlier: where we stopped (28 Nov)

Done 28 Nov: all tests pass (site, accounts, 218 database, 30 email);
migration 015 run; Supabase sends sign-up emails through Gmail (custom SMTP on),
email rate limit 100/hour; nightly clean-up moved to 03:17 Dhaka. Hosting:
Cloudflare Worker copy built and working (see "Hosting"); live site still on
Vercel until the domain is bought.

**Launch waits for all of these (owner, 28 Nov), one task at a time:**
1. **Domain (29 Nov):** she buys it on Cloudflare (Domain Registration). Guide her
   step by step BEFORE she pays. Then `python3 scripts/move_site.py https://DOMAIN`,
   attach the domain to the Worker (Settings → Domains & Routes), and part 3 of
   `docs/MOVING-HOSTS.md` (Supabase URLs, Google origins, Turnstile hostname,
   Edge Function, email templates, test together). Then retire Vercel.
2. **Design, she chose A + C and wants very nice animations:** A = more "wow",
   sports-brand feel (Nike/Adidas): big photos, bold headings, her line drawings
   used more. C = My account as a game-style player profile: big player card,
   stats and badges up front. Start from the Google-style sample (branch
   `account-google-sample`: side menu with icons, profile rows; she said "good
   but I want it better"). Samples first (screenshots), live only after her yes.
   Then the animations sample for the public pages, then the other pages.
3. **Bangla on every page** (home done), after the design work, per
   `docs/translation/BANGLA-VOICE.md`, then `python3 scripts/build_bn.py`.

## Older notes (18 Nov, 02:00)

1. **Opening photo and "Glimpse of us": LIVE since 18 Nov.** She chose "Cinema":
   full-screen spike photo (original `hero-spike.jpg` / `-tall.jpg`, only 1280 wide,
   no bigger copy exists), darker film grade + grain (`assets/photos/grain.png`),
   fades to black beyond 1440px, photo moves slower than the words on scroll
   (showy mode only, `js/hero.js`); phones: photo shifted so the jumping player is
   further right. "Glimpse of us" = straight 3D cards (no tilt, her wish): front
   card centred, others wait further back, caption under the row (`js/gallery.js`).
   Styles in `css/home.css` (body classes `hd sc`). Samples A to E stay on branch
   `glimpse-sample`. She wants the site **flashy, a big project**: next design
   ideas need a sample first.
2. **Emails: LIVE since 18 Nov** (job run by hand, log said `EMAIL_MODE: live`). Old note: All GitHub secrets and the variable exist (see
   "Emails" below). A test email arrived on 17 Nov ("Sent 1, failed 0"). She
   has **not yet** switched `EMAIL_MODE` from `test` to `live`. Last instruction
   given: GitHub → Settings → Secrets and variables → Actions → Variables →
   `EMAIL_MODE` → pencil → `live`. After that, run the job once by hand and read
   the log (see "Emails").
3. **Migration 015: run and confirmed 28 Nov** (`delete_unconfirmed_accounts(7)` returned 0).
   Nightly clean-up job `oc-delete-unconfirmed` exists (checked 28 Nov); moved to
   21:17 UTC = 03:17 Dhaka (015 updated; she was given the one line to run).
4. **Bangla rework IN PROGRESS (19 Nov)**: rules in `docs/translation/BANGLA-VOICE.md`
   (read it first). Home page done.
   Older note: **Bangla: UNBLOCKED 18 Nov.** Owner's decisions: style like Prothom Alo sports
   (Bangla, everyday English words in Bangla letters: টুর্নামেন্ট, চ্যাম্পিয়ন), and
   **no pronouns**: write sentences so they need neither আপনি nor তুমি (impersonal
   forms, e.g. "অ্যাকাউন্টে লগ ইন করুন" is out; prefer "লগ ইন" / noun phrases /
   passive). Translate the **idea, not the words**: what is classy in English can be
   cringe in Bangla (her examples: "our air we breathe", "fragrance partner" →
   সুগন্ধি পার্টনার sounds cheap). Rewrite all Bangla in `docs/translation/`
   (581 strings, 306 empty), then `python3 scripts/build_bn.py`.
5. **Open work she asked for on 18 Nov** (do in this order, samples first for design):
   - Account page design: LIVE 18 Nov. Sections (Overview, Profile, Team "coming
     soon", Settings, Privacy and data; `js/account-sections.js`,
     `css/account-sections.css`, hash links #profile etc.), Google-style tabs, her own
     drawings as line art (`assets/lineart/`, all drawn by her incl. the two pose
     sheets; use only as line art): volleyball card = jump, futsal = fb-strike,
     both = both; login wallpaper `wall.svg`. Player code in the display face.
     Menu bar shows the player's initial when logged in (`ocHeaderInitial` in
     components.js, letter saved as `oc_initial`). New texts EN+BN in OC_TEXT.
     Tests updated 28 Nov: `account-flows.js` and `more-checks.js` open the
     #profile / #settings / #privacy tab first. Write their output to a file
     (`> log 2>&1`): piping into `tail` under `timeout` loses it.
   - 18 Nov fixes done from docs/WEBSITE-AUDIT-2026-11.md: OFC/OVC abbreviations
     gone in English, Season 5 text says accounts are open + "Create your player
     account" link, Player stories kicker, sign-up says one email per player.
     Slot rule decided 18 Nov: first to pay gets the slot (Rules page fixed).
     Forfeit decided 19 Nov: under 6 players → 15-minute wait → first set lost → another
     15 minutes → walkover (Rules page fixed).
     Payment Policy 1.2 written 19 Nov (her decisions): any bKash number, valid
     transaction ID only; three prices per event (Season 5: early 3,500 / regular
     3,800 / late 4,000 BDT); hartal for everyone → reschedule; only some teams
     can't come, genuine reason → 50% refund; refunds within 5 days; waitlist teams pay only when offered a slot (24 hours). Not on the public site (shown in team
     registration later). When teams are built: she must run
     `supabase/seed/legal_documents.sql` again to register Payment 1.2.
     Still needs HER decisions (ask one at a time): futsal rules text, refund rules confirmed, Silhouette
     spelling. Photos decided 19 Nov: cover EVERYONE at the venue (FAQ updated EN+BN,
     venue sign text in SEASON-5-LAUNCH-PLAN.md); player Media Consent unchanged.
   - Google-style account SAMPLE made 28 Nov (branch `account-google-sample`,
     `css/account-google-sample.css`, CSS only, added on top of the page): side
     menu with icons on laptops, active item as a pill, rounder cards, Profile as
     label|value rows. Her answer 28 Nov: "good but I want it
     better". Before going public she wants: (1) a better account design, (2)
     Bangla fixed on all pages, (3) the whole site looking better, with real
     animations. Launch waits for all three. Domain is bought first. Not done yet: tap-to-edit rows (JS).
     Animations sample not started (session limit).
   - NEXT (her request 18 Nov 16:50): make My account look and work like Google's
     account settings page (left side menu with icons on laptop, rows you tap to
     edit, clean cards), sample first; UI must be perfect before launch. Team
     registration fixes in docs/REGISTRATION-WHAT-IF-AUDIT.md come with the teams build.
   - Audit all English writing on every page, then the Bangla rewrite above.
   - Design pass on the other pages (samples first).

## Who and how to work

- Owner: Uriana, founder and head organiser (an adult). Not a developer: plain
  words, show previews (screenshots), confirm before big or irreversible changes.
- **Give the owner ONE task at a time**, wait for "done", then the next. She
  often writes "don" for "done".
- When she must paste SQL, give **raw GitHub links**:
  `https://raw.githubusercontent.com/ObsidianCup/obsidian-cup/main/supabase/migrations/<file>.sql`
  (she selects all, copies, pastes into Supabase → SQL Editor → New query → Run;
  then `notify pgrst, 'reload schema';`). She once pasted an Edge Function into
  the SQL Editor: say exactly where each thing goes.
- She often says "dont make changes yet" or "show me first": discuss or sample
  first, build only on "go". **Design (17 Dec 2026): small fixes go live without a sample;
  new looks (new page, home layout, colours, fonts, logo, anything players clearly notice)
  get a sample first.** See CLAUDE.md.
- She runs the UX skills (vectorlab-ux-skills, `ux-audit`, frontend-design,
  site-audit). Follow `.ux-profile.md` in all UI.
- Security, no compromises: the repo is public. Never put secrets, the Supabase
  secret key, real player data or personal email addresses in the repo or chat.
  Only the Supabase Project URL and publishable key may appear in chat. Secret
  keys and passwords go straight into Supabase / GitHub settings by her.
  No direct AI database access. No AI photos of players. Permissions live in
  the database (RLS). Screenshots with player details: never copy them anywhere.
  The Notion roster pages hold phone numbers, emails and emergency contacts
  (including minors): never copy them.
- **2FA is already on everywhere** (GitHub, Supabase, her other accounts). Never
  ask again.
- **Do not suggest a lawyer** (she cannot afford one).
- Do not trace or copy other people's drawings or artwork.
- Tournament facts must match her Instagram (@obsidian.volleyball,
  @obsidian.futsal); ask when unsure. No placeholders on the live site.
- Commit messages end with the co-author lines the session provides.

## Site basics

- Static HTML/CSS/vanilla JS. `main` = https://obsidiancup.vercel.app (every
  push deploys). Strict security policy: **no inline scripts**, no inline
  `<style>` blocks; each page has its own `js/page-*.js`.
- Design "Obsidian Glass" (`css/glass.css`, `css/account.css`,
  `js/components.js`). Colours: page #0b1012, panels #151c1f, lines #2a3337 /
  #3d484c, text #eeeae3, soft #c9cfd0, mist #a7b0b2, Ice #d7e9ec (main button,
  focus), **amber #f2b84b only for "Next up" / live status**. Fonts (self-hosted
  in `assets/fonts`, no Google): Unbounded 500/600, Figtree 400/500, Noto Sans
  Bengali. Rules in `.ux-profile.md`: ≤3 weights, body 16px, nothing under
  12px, 8px grid, sentence case, 44px tap areas, buttons never disabled.
- **Motion:** "showy" mode is **live for everyone** since 16 Nov
  (`MOTION_DEFAULT = 'showy'` in `js/motion-boot.js`; `?motion=calm` previews
  the calm site; back to calm = set it to `'calm'`). Files `js/motion.js`,
  `css/motion.css`. Off under reduced motion; account, organiser and legal
  pages stay calm. Test: `scripts/site-tests/motion-checks.js`.
- **Home page now:** full-width opening photo `assets/photos/hero-spike.webp`
  (phone crop `hero-spike-tall.webp`) with the headline on top; "Season 4
  champions" with **Champions / Runners-up** labels; **"Glimpse of us"**
  slideshow (18 photos, dark band, front photo bright, others dimmed, changes
  every 4 s, waits 8 s after a manual move, no pause button by her choice;
  `js/gallery.js`); closing block "Were you there?" (share your experience,
  email us).
- **Volleyball seasons are numbered 1 to 4 in date order** (her numbering, as in
  Notion): S1 Obsidian Volleyball Cup (Jan 2026), S2 All Stars Cup (Feb), S3
  Super Cup (Apr), S4 Obsidian Volleyball Cup (1–4 Jul). Each heading says
  "Season N" with the tournament name underneath. Anchor ids `ovasc-s1`,
  `ovsc-s2` kept so old links work. **Unconfirmed:** whether Instagram counts
  the same way.
- Each season on Volleyball / Past seasons shows champions, runners-up,
  individual awards (MVP, best spiker, setter, receiver; she approved showing
  these names) and team lists (S1–S3; **Season 4 team lists missing**: she has
  to send U19 boys (5) and girls open age (6) team names).
- Team spellings she confirmed: **Silhouette (30 Nov, was Silhoutte), Zenith, Dhaka Colonizers, Team 01** (futsal runner-up, real name, 19 Nov).
- Analytics: Google Analytics **off** (`analyticsEnabled: false`); the public
  site sets no cookies and makes no outside requests. Turning it on needs a
  Privacy notice update and a cookie choice first.
- SEO: home title names the sports and country; `SportsOrganization` JSON-LD;
  `llms.txt`; `/.well-known/security.txt` (renew before 1 Nov 2027).
- Photos: `assets/photos/*.webp`, re-encoded, no camera or location data, max
  1100px tall. Her 21 extra photos from 17 Nov are in the chat history only;
  unused good ones: Season 1 indoor photos, warm-ups.

## Player accounts (Supabase)

Database: migrations **001–016** written. She ran 001–014, 008 (late, 17 Nov)
and 016; **015 uncertain** (see "Where we stopped"). Accounts are **public**
(`accountsEnabled: true`, 16 Nov). Organiser page `/pages/admin.html` (two-step
login) works.

What exists:
- Sign up (asks **full name first**, then email and password; name sent as
  `full_name`), log in (email+password, Google, player code via Edge Function
  `login-with-code`), Turnstile, throwaway email domains blocked
  (`blocked_email_domains` table).
- "Your account is not finished yet" card when name, date of birth or gender is
  missing, with a button to the first empty field.
- Menu says **"My account"** (phones: "Account") when someone is logged in on
  that device (`ocSignedIn` in `js/components.js` reads the saved session).
- Player card shows **"Jersey 23"** (it said "#23" and she took it for an error).
- Profile, private photo (organiser list shows small photos too), consents
  (Terms 1.2, Privacy 1.4, DOB 1.2), delete account (14 days; the email job
  carries out the deletion).
- Events / categories / teams tables exist (009) but there is **no team UI**.

## Emails

- GitHub Action `send-emails.yml` (timer every 15 min; GitHub often runs it
  hours late). Claude can start it and read the log:
  `gh workflow run send-emails.yml -R ObsidianCup/obsidian-cup --ref main`,
  then read the job log with `gh api` (hide addresses with sed).
- GitHub secrets (all set 17 Nov): `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (a new
  key named `github-email-job`), `GMAIL_USER` (obsidiancup.official),
  `GMAIL_APP_PASSWORD` (a new app password "GitHub email job"), `EMAIL_TEST_TO`.
  Variable: `EMAIL_MODE` = **test** (switch to `live` is pending).
- **Do not delete** the older Google app password "Obsidian Cup Website": it is
  in use elsewhere (probably Supabase's sign-up confirmation emails).
- Templates allowed: welcome, code_changed, deletion_requested,
  deletion_cancelled, account_deleted (016 fixed the last three being thrown
  away, and a code change after an expired welcome sending nothing).
- Emails older than 7 days are never sent. Supabase itself sends confirm-email
  and reset-password messages; custom SMTP is ON (checked 28 Nov): smtp.gmail.com,
  sender "Obsidian Cup" <obsidiancup.official>. Gmail allows about 500 emails a
  day. Supabase's own warning about Gmail being a personal sender is expected.
  Rate limit for sending emails set to 100 an hour (28 Nov).

## Security

All of `docs/SECURITY.md` is done: migration 014, Edge Function redeployed,
security headers, vendor fingerprints, Dependabot, CodeQL (0 alerts), secret
scanning + push protection, private vulnerability reporting, "Protect main",
Supabase URL / sign-in / Turnstile settings checked. She keeps "Allow new users
to sign up" on. Two Dependabot PRs (#1 checkout v7.0.1, #2 setup-node v7.1.0)
are open; commit ids match the official tags; merge after emails are live and
re-check the job runs.

## Bangla (on hold)

Source files in `docs/translation/`; after changes run
`python3 scripts/build_bn.py` (regenerates `js/lang-site.js`). Many lines
changed since Nov have **empty Bangla** (English shows). She finds the current
Bangla stiff (word for word, odd loanwords). Research (Prothom Alo sports, bKash,
read with Firecrawl): Bangladeshi sites write everyday English loanwords in
Bangla letters (টুর্নামেন্ট, চ্যাম্পিয়ন, রানার-আপ) and use অনূর্ধ্ব-১৯. Two
styles were offered (A: like Prothom Alo, "আসর" for season; B: mixed with
English letters for names and terms), plus আপনি or তুমি. **No answer; on hold.**

## Hosting

Vercel says the free plan is not allowed for this site. **Decided 28 Nov: move to
Cloudflare (free).** Built 28 Nov as a Cloudflare **Worker** with static assets
(not Pages): `wrangler.jsonc` (html_handling none, keeps .html addresses),
`.assetsignore` (docs, scripts, supabase not published), `_redirects` ends with
`/ /index.html 200`. Builds itself on every push to main. Copy works at
https://obsidian-cup.obsidiancup-official.workers.dev (checked: home, account,
404 for docs). This session's network cannot open workers.dev; check with
Firecrawl. Next: final address (own domain or workers.dev), then
`move_site.py` and part 3 of `docs/MOVING-HOSTS.md`.
She buys a domain on 29 Nov (Cloudflare Domain Registration), then the move.
The site moves easily: `docs/MOVING-HOSTS.md`, `site.json`,
`scripts/move_site.py`, `scripts/build_host_files.py`. A new host's address
must also be added in Supabase → Authentication → URL Configuration.

## Decided, not built (wait for "go")

From `docs/PLAYER-ACCOUNTS-PLAN.md`: teams (one team link, any confirmed player
creates a team, captain must be a player, vice-captain required), parent consent,
bKash payment with transaction ID, ID check. Build order: teams → parent consent
→ payment, approve lists, waitlist, reminders. Read
`docs/REGISTRATION-WHAT-IF-AUDIT.md` first.

## Open questions for the owner

- Lusion-style redesign: screenshots of what she likes, then sample approval.
- Switch emails to live.
- Instagram season numbering the same as the site's Season 1–4?
- Super Cup (Season 3) boys runner-up: Zenith? (she is checking)
- Season 4 team lists (U19 boys, girls open age).
- Host decision. Season 5 dates, venue, fee, slots.
- Rules page: slot order and forfeit timing disagree; no futsal rules yet.

## Tests (all passing 28 Nov)

- `supabase/tests/rls_test.mjs`: 218 database checks (PGlite; run
  `node rls_test.mjs <repo path>` from a folder with `@electric-sql/pglite`).
- `scripts/email/sender_test.mjs` (30). Both Node tests find packages from
  their own folder: copy the test into a scratch folder with `pglite` /
  `nodemailer` installed and run it there.
- `scripts/site-tests/` (serve the site on localhost:8765 first):
  `full-audit.js`, `account-flows.js`, `more-checks.js`, `motion-checks.js`,
  `signup-checks.js`. Test browser: `NODE_PATH=/opt/npm-tools/node_modules`.
- `python3 scripts/build_host_files.py --check`, `python3 scripts/check_vendor.py`.
- Not testable from a session: real logins, Google, Turnstile, live sites
  outside the allowlist (lusion.co was blocked).

## Links

- Live site: https://obsidiancup.vercel.app
- Account page: https://obsidiancup.vercel.app/pages/account.html
- Organiser page: https://obsidiancup.vercel.app/pages/admin.html
- GitHub secrets: https://github.com/ObsidianCup/obsidian-cup/settings/secrets/actions
- Notion source for past seasons: "Obsidian Volleyball Database" (Season 1–4
  pages; Notion's "Season 4" page was a copy of Season 3, her own text is the
  source for Season 4 awards).

## Moved from the handover, 23 Dec 2026

- 18 Dec: film strip on phones: swiping now uses touch events (pointer events alone failed on
  her phone). With "reduce motion" on, the strip doesn't drift by itself (by design); swiping still works.

- 18 Dec: hero photo sharpened (small fix, live). She sent 10 new volleyball photos (all ~1280px);
  not on the site yet. Whole-site polish plan given to her (thread "Make the website look
  award-winning"): sharp big photos, calmer home top, fewer sections, more space, phone first.

- 18 Dec 2026: owner keeps the `redesign` branch (keep pushing main:redesign).

- 25 Dec 2026: parent consent built three times: a parent page with a one-time link, then a phone call by the
  organiser (both turned down as too complicated), then the live one: the player's tick plus an email to the parent.

## Moved from the handover, 28 Dec 2026

- 18 Dec: design review given to her (page by page, vs award-winning sites of any kind). Polish
  live (end of `css/brand.css`): brighter page-top photos on laptops (phones kept darker for
  reading), bigger/lighter small labels, visible season numbers, grain no longer flickers.
  Next: home page sample for a new look (big bright photos, one signature colour, calmer
  headings, her drawings as a feature, less repetition) — sample only, live after her yes.

## Moved from the handover, 28 Dec 2026

- 20 Dec: all site photos gently sharpened into `assets/photos/s/` (full, s/sm, s/xs; new paths so
  caches refresh); srcsets now offer the full size too. Old `photos/*.webp`, `sm/`, `xs/` kept for
  the share-image script; can be removed later. No AI upscaling (would invent detail on players).

- 20 Dec: Volleyball page new layout live (owner said yes): seasons in panels, award tabs per
  category with MVP tile (`js/awards-v2.js` replaces brand.js there), teams fold away, volleyball
  gallery (all non-futsal photos). Her 10 new photos added to Glimpse of us. Heading white-block bug
  in showy mode fixed. Next: offer the same layout for Past seasons and Futsal.

## Moved from the handover log, 28 Dec 2026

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

- 28 Dec: proofread every page in both languages. Register switch (above); 29 account lines that showed English in Bangla;
  ID wording matches what happens; late payment question; Founding player badge works; lighter photos on Futsal and
  Player stories; six unused files gone (main, hero, gallery, brand .js, home, style .css); phone tilt sensors allowed
  for the card. Her asks: "Next up" fades into the page, whole huddle on About (`.br-pos-huddle`), also in the film.
  Tests: all site tests, axe 0 issues, database 429, emails 83.
- 28 Dec: practice run again, now with an under-18 player: sign up to confirmed works. Pages: a paid team is
  confirmed as soon as the last ID is approved (was: hourly) and no longer says "pay the entry fee"; signing
  up in Bangla sets emails to Bangla. Tests: database 463, emails 93, site checks pass. Bangla drafts for
  her: acct.tmReleased, tmRdSoon and the captain emails (`teamLetter` in `templates.mjs`),
  tmPayBy*, tmLate, tmVice*, tmErrPayOver, evPayBy to evErrCaptain, reg3-15, rules-17.
- 25 Dec: log in, sign up, reset and agreement messages now show right above the button (`formMsg` in
  `js/account.js`; #authMsg at the top is only for notices). Test: `login-error-checks.js`.

## Moved from HANDOVER, 28 Dec 2026

- 28 Dec: banners fit the screen height as well as the width (`100svh` rules at the end of `css/pages-v2.css` and
  `css/home-v2.css`): title and lead show on opening from 320 px phones to big screens and short laptop windows.
  About: huddle on the right with the words beside it on wide screens, photo above the words on upright ones. Sideways
  scrollbar on About, Past seasons and Volleyball gone (partner strip uses 100vw; `.v2p main` clips it). Partner logos can
  be swiped on phones (`swipe` in `js/flair.js`, test `swipe-checks.js`).
- 28 Dec: late payments until 3 days before the tournament (037), Payment Policy 1.3. Bangla drafts for her: rules-17, rules3-15,
  faq-31, reg3-15, tmPayByLate, tmReleased, tmErrPayOver, evLateFee, evPayByHint, evErrLastDay, `teamLetter` reminder. Database 473, emails 96.

## Moved from the handover, 28 Dec 2026

- 20 Dec: all public pages now in the new style (owner said yes): `css/pages-v2.css`. Volleyball
  header photo is her new `block-at-net.webp`. Account, organiser and legal pages unchanged.
- Tests last all passing 14 to 15 Dec: site tests, axe 0 issues, page jumps under 0.05.
- Late reset email (28 Dec): the email itself took 1 second. The page refused a press made before Cloudflare's check was ready, so nothing was sent. It now waits up to 10 seconds (log in, sign up and reset).
- Practice run of Season 5 registration done 23 Dec on a private copy (real migrations, test
  players, phone screen): sign up, ID check, start team, join, pay, confirm, waitlist, release.
  Page fixes are live. Migration 031 (team list shows who is really ready): she ran it 24 Dec
  (her word; it cannot be checked from the cloud session).
  Not in our migrations: `rls_auto_enable` (Supabase's own). The story form is open on purpose, 40 an hour;
  leaked password protection is off.
- 28 Dec: "ID already seen" (038). Bangla drafts for her: idVerified to idParentSend, rules3-12, the `id_seen` email. Database 494, emails 118.

## Moved from HANDOVER.md on 28 Dec 2026

- 28 Dec, safety: `docs/IF-SOMETHING-GOES-WRONG.md` (worry about a child, data leak, lost phone, fake payment, backups). Full
  backup now holds teams, payments and events too (new table = add it to `BACKUP_TABLES` in `js/admin.js`). An ID photo that
  could not be deleted shows a button. Google Analytics addresses are out of the security policy while it is off.
- 28 Dec, easier for everyone: Bangla headings get room (line height 1.25, no tightened letters; rule at the end of
  `css/glass.css`), box borders 3:1 (`--line-control`), hints and errors tied to boxes (`linkHelp` in `js/account.js`), a new
  step or tab takes focus and the page title, tab bar never covers focus, "Find a rule" list and full-width text on Rules,
  "For parents" on Questions, to-do items link to the right part of Profile, skip link readable. Test: `ease-checks.js`.
  Still by hand: TalkBack on a real Android phone.
- 28 Dec: registration walkthrough videos, captain and player (Library `season-5/walkthrough/`, filmed on the practice copy with `practice-run/film.js`, `story.js`, `comp.py`; run again after the Team page changes). "Change" in the squad list no longer breaks over two lines.
- 29 Dec: registration written out for first-timers (her words: "dont just assume people know"): how to add players in step 1, what a waiting player does, who pays, where the fee is paid, "Step 2 of 5" while signing up, join requests on top, the start form closed for people who already have a team or an invite, My team / My profile / Trophy room in the menu when logged in. Bangla drafts for her: thAdd1 to thPayHow, tmStartNot, stepOf, stepThen, reg3-11, regopen-1.
