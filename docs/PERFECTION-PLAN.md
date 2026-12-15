# Perfection plan: the whole website, run in one go

Written 2 Dec 2026 after the owner asked for an "overthinking session" on procedures, mechanics,
UI/UX, accessibility and design, to run all at once the next week. Nothing in this file is built
yet unless it says **done**. Work top to bottom; each block ends with what to test.

Read first: `CLAUDE.md`, `.ux-profile.md`, `docs/HANDOVER.md`.

---

## 0. How to run it next week

1. Ask the owner the decisions in section 1 in **one message** (numbered, short). Build what does
   not depend on them meanwhile.
2. Work in batches, in this order. One commit per batch, tests after each, screenshots to the owner
   at 375px and 1280px, English and Bangla:
   - A. Fixes and accessibility (sections 3, 9): low risk, no design change.
   - B. Menu bar, profile picture, footer (section 4).
   - C. My account restructure, badges, holographic card (sections 5, 6).
   - D. Home page and public pages (sections 7, 8).
   - E. Speed (section 10), search and sharing (section 11).
   - F. Processes and emails (section 12).
3. Only push to `main` + `redesign` after the owner says **"live"** (and after all test suites pass).
4. Update `docs/HANDOVER.md` at the end of every batch.

Part B (second review, end of this file) adds: a full test season before registration, email
limits, the database plan, an emergency plan for registration day, page-jump fixes (Legal page
0.59 to 0.73, Home in Bangla on phones 0.42), Past seasons missing its `<main>`, and the season
what-if stories. Its must-fix list (B1) goes first.

Smaller stamps (2 Dec) are also on the branch, not live.

Already on the work branch, not live yet (2 Dec): text no longer cut at the top, "Find your game"
heading, badge counter fix. Publish with batch A.

---

## 1. Decisions the owner must make first

1. **answered 14 Dec: soft corners everywhere** **Corners on public pages.** `.ux-profile.md` (29 Nov) says square on public pages; the handover
   (30 Nov) says "soft corners everywhere, her choice A". Today the site mixes both (square menu,
   soft photos). Pick one rule: (a) soft corners everywhere, (b) square public pages, rounded account.
2. **answered 14 Dec: keep them as a retro touch** **All caps.** Her profile bans all-caps text, but recent work uses it on purpose: the film edge
   print ("OBSIDIAN CUP"), "EARNED/LOCKED" on the badge backs, "NOT YET". Keep as a deliberate retro
   detail, or switch to small sentence case?
3. **done 14 Dec (live)** **My account tabs** (section 5): agree the five tabs and the bottom tab bar on phones.
4. **Badges look** (section 6): agree the calm one-colour look with colour on hover/tap.
5. **Opening animation on Home** (section 7): spike line, quiet glow dot, or nothing.
6. **Rules page in the menu.** `rulesVisible` is still `false` in `js/config.js`. Show it now
   (futsal rules exist since 30 Nov)?
7. **Bangla she wrote vs. Claude drafts.** `docs/translation/bn-claude-drafts.json` lists lines
   Claude wrote. She reads them once, or a trusted Bangla reader does.
8. Still open from before: one official bKash number; Season 5 dates, venue, fee and slots;
   domain on Cloudflare; second organiser account; migrations 023 to 025 run?; Season 4 team lists;
   "Team 01" real name; Super Cup boys runner-up.

---

## 2. Measured on 2 Dec (phone size, local copy)

| Page | Weight | Files | Notes |
| --- | --- | --- | --- |
| Home | 2,025 KB | 51 | gallery photos are most of it |
| Futsal | 1,553 KB | 27 | three photos 150 to 244 KB each |
| My account | 1,430 KB | 27 | pattern.svg 236 KB, phone library 175 KB, login library 213 KB |
| Others | 560 to 960 KB | 20 to 31 | |

- `js/lang-site.js` (all the Bangla, 224 KB) loads on **every page, in English too**.
- Footer links are **19px tall** on phones; WCAG 2.2 asks at least 24px, her profile says 44px.
- Contrast on the page colour: mist text 8.7 (good); locked badge text #5c6669 **3.2 (fails 4.5)**;
  locked number #6f7a7d 4.3 (just fails); `--line-strong` #3d484c **2.0 (fails 3:1 if used as the
  only border of a control, e.g. inputs and the language switch)**.
- No text under 12px. No script errors on the public pages.
- Structured data only on Home, Questions, Futsal, Past seasons, Volleyball (not About, Rules,
  Register, Fixtures, Player stories). Homepage title and `llms.txt` exist.

---

## 3. Design system: make everything one family

- **One corner rule** (decision 1), written into `.ux-profile.md`, applied with one token
  (`--r` in `css/glass.css`) instead of values spread over brand.css, flair.css and account css.
- **Type scale.** Write the heading sizes as 5 tokens (display, h1, h2, h3, small heading) and use
  them everywhere; today sizes are set per page with many `clamp()` values.
- **Spacing.** Section padding differs per section (big empty gaps above Glimpse and before
  "Were you there?"). One section rhythm: 96px laptop, 64px phone.
- **Colour.** Ice = action and focus only. Amber = "Next up", live and the Legacy badges only.
  Check every page for other uses.
- **Gradient text.** All big headings use gradient text; the cut-off fix is done on the branch.
  Any new gradient heading must use the same rule (padding plus negative margin).
- **Line weights.** Hairlines are 1px everywhere; some are 0.6 to 0.8px (stamps), fine on retina,
  faint on cheap phones.
- **Icons.** One stroke width (1.6) and one size grid (20/24px).
- **Footer tagline** reads "Carved by legacy, crowned in obsidian" (lowercase) in
  `js/components.js` and in the footer description; the owner's tagline is
  "Carved by Legacy · Crowned in Obsidian". Make every copy the same.

---

## 4. Menu bar, profile picture, footer

### Profile picture in the menu bar (owner, 2 Dec)
Today the logged-in button shows only the first letter in a square box, which looks like the menu
button next to it. Plan:
- On My account, once the photo has loaded, draw it into a 96 x 96 canvas and keep it in the
  browser (`localStorage` `oc_avatar`, WebP data, about 4 KB). Public pages never load the login
  library, so this is the cheapest way. Delete it on log out (with `oc_initial`), and when the photo
  is removed or replaced.
- The button becomes a **true circle** (allowed: "only true circles stay round") with a 1px Ice
  ring, the photo filling it; the letter stays as the fallback. 44 x 44px tap area.
- Privacy: the picture stays on the player's own device; nothing new is sent anywhere. Mention it
  in the privacy notice line about the browser storage.
- Later (optional): tapping it opens a small menu: My account, Trophy room, Log out.

### Menu bar
- The gliding line under links: checked on 2 Dec, it lines up at every width; the links now stay
  centred whether logged in or not. Ask the owner for a screenshot if she still sees it off.
- Phone menu: the "Close menu" tooltip can show on open when a mouse hovers there; on phones it is
  hidden. Fine.
- **Focus not hidden** (WCAG 2.2, 2.4.11): the header slides away when scrolling down; when a
  keyboard user tabs to a link under the header, scroll it into view below the header
  (`scroll-padding-top: 80px` on `html`).

### Footer
- Links 19px tall: give each 44px height on phones (padding), or at least 24px with spacing.
- Tagline casing (section 3).

---

## 5. My account: tabs and structure

Today: tabs Overview, Profile, Team, Settings, Privacy and data. Overview stacks 8 blocks
(player card, numbers, current tournament, badges, honours, story, profile checklist, "before your
first tournament"), so it reads as one long page.

**Proposed tabs** (each its own address, e.g. `#trophy-room`, back button works):

| Tab | Contents |
| --- | --- |
| Home | Player card, current tournament, one "Next steps" list (merge "Your profile" and "Before your first tournament", one progress bar) |
| Profile | Details form, ID |
| Team | As now |
| Trophy room (new) | Badges, honours, your Obsidian story, your numbers |
| Settings | Language, player code, log out, privacy facts, delete account (merge Settings and Privacy) |

- **Phones:** tabs as a fixed bar at the bottom (icon + short label, 5 items, 56px tall, safe area
  for iPhones). Today they are a sideways-scrolling row at the top where some tabs are off screen.
- **Focus:** switching a tab moves focus to the tab's heading (screen readers announce it);
  `aria-current="page"` on the active tab (already done for the links).
- **Empty states:** Honours, Story and Numbers before a first tournament become one short line
  with one action, not big empty boxes.
- **One log out:** keep it in Settings (and in the profile menu if built); remove the one at the
  top of Overview.
- **Welcome line:** "Welcome back, Season 3 champion" style line (already in the build plan) on Home.
- Keep `js/account.js` untouched: `js/account-sections.js` only moves existing cards (that is how
  it works today); add the new tab there.

---

## 6. Badges and the holographic player card

### Badges (owner, 2 Dec: "huge", "can't tell which are locked", "one calm colour, colour on hover")
- Smaller: about 92px wide on laptops (all 7 in one row), 3 per row on phones.
- **One calm look for all**: paper border and drawing in soft grey-ice; the Ice/Amber colour only
  on hover, keyboard focus and while flipped.
- **Earned vs locked by shape, not colour** (colour-blind players): earned = solid frame, full
  drawing, small tick in the corner; locked = dashed frame, faint drawing, small lock in the corner;
  plus "Earned" / "Locked" in words under the name.
- Raise locked text to at least #8a9497 (4.5:1).
- Flip: keyboard Enter/Space already works (it is a button); screen readers read the back without
  flipping (the back is in the button); with "reduce motion" the flip is instant (done).
- Fix done on branch: the "x of 7 earned" counter updates whenever any badge changes.
- Code: `js/oc-stamps.js` (drawings, `ocStampSync`), `css/account-card.css` (stamps section).

### Holographic card feels rough (fixes 1, 2, 4, 5, 6 done 14 Dec; 3 (shine layer) left: changes the look slightly, sample first) (owner, 2 Dec: "rusty on laptop, touch maybe rusty on phone")
Causes found in `js/account-card.js` and `css/account-card.css`:
1. **Feedback wobble:** every frame it measures the card with `getBoundingClientRect()` while the
   card is already rotated, so the measured box changes with the tilt and the angle jitters.
   Fix: measure once on `pointerenter` (and on resize/scroll), not on every move.
2. **Lag steps:** during tilt the transform has an 80ms linear transition, so each new angle
   restarts a small animation. Fix: no transition while tilting; smooth in JS instead
   (each frame move 15 to 20% of the way to the target angle) and ease back on leave.
3. **Heavy repaint:** the shine layer uses `mix-blend-mode: screen`, a `hue-rotate` filter, a 220%
   gradient whose position changes every frame and a moving radial mask. Fix: move the shine with
   `transform` on a larger layer (composited) instead of `background-position`; drop the
   `hue-rotate` filter (shift the colours with two stacked layers' opacity); keep one gradient.
   Add `will-change: transform` only while tilting.
4. **Big ID card** (`#idcCard`) sets the variables on every `pointermove` with no frame limit.
   Same fixes.
5. **Phones (gyroscope):** readings are noisy and not smoothed; the starting position is taken from
   the very first reading. Fix: smooth readings (low-pass), recentre slowly over a few seconds,
   cap at 30 updates a second, stop when the card is off screen or the tab is hidden.
6. **Touch:** a finger dragging over the card tilts it while the page scrolls, then snaps back on
   `pointercancel`. Fix: on touch, tilt only follows a press-and-hold on the card (or only the
   gyroscope), never during a scroll; ease back instead of snapping.
- Test on a real laptop trackpad and a real Android phone (most players use Android); check
  60 frames a second in Chrome's performance panel.

---

## 7. Home page

- **Opening:** today a tiny amber dot flies over the headline and lands as the "Next up" dot;
  hardly visible and meaningless. Options for the owner (decision 5): a sharp Ice "spike" line from
  the spiker's hand through the headline, once, under 1 second; or a quiet glowing "Next up" dot;
  or nothing.
- **"Next up" box** (done 15 Dec) sits on top of the player in the photo and is hard to read: put it in a solid
  dark panel joined to the numbers row.
- **Numbers** (5 / 48 / 575+ / 2) count up once when they come into view (showy mode only).
  "2 sports so far" is on the branch.
- **Order:** top, Find your game (sports), Season 4 champions, Glimpse of us, Every season, sign-up
  steps, partners, Were you there?
- **Every season list:** "01 Futsal Season 1" between volleyball 04 and 03 reads as jumbled; add a
  small VB / FS label next to each number.
- **Glimpse of us** (film strip, done and live): check the slow drift does not fight a phone
  swipe; add the season to each frame's edge print only where the season is known for sure.
- **Gaps:** close the two large empty bands (section 3 spacing).
- Season 5 section: add a rough month when known; "Create your player account" is already there.

---

## 8. Public pages, one by one

- **Volleyball / Futsal / Past seasons:** the big season numbers are clipped 3px at the top by
  their card edge (decorative, check visually); season numbering explainer line (Season 1, then
  Super Cup, All Stars Cup...) on Past seasons; partner block repeated on three pages: keep on Home
  and About.
- **About:** "Who we are" trimmed (branch). Add a "Partner with us" line with the email.
- **Questions (FAQ):** check every answer against the Rules after the 2 Dec rewrite (team lists
  lock 5 days before; captain removes players); add the 7-day withdrawal after a date change if the
  payment policy keeps it.
- **Rules:** show in the menu (decision 6). Plain voice done 2 Dec.
- **Register:** step list matches the real flow (account, team link, ID, payment).
- **Fixtures:** empty until Season 5; make the empty state say when fixtures appear.
- **Player stories:** heading promises stories that are hidden; either publish real ones (owner
  confirms) or keep "Share your experience". The form opens the mail app, which fails on many
  phones: save stories to the database instead. **Done 14 Dec (028; owner must run it).**
- **Legal / privacy:** add a line about the profile picture kept in the browser (section 4).
- **404:** fine (cut-off fixed on branch).

---

## 9. Accessibility: WCAG 2.2 AA, item by item

Her target is WCAG 2.1 AA; aim for **2.2 AA** (it adds the items marked *new*).

| Check | State | Action |
| --- | --- | --- |
| Text contrast 4.5:1 | locked badge text 3.2, number 4.3 | raise to #8a9497 or lighter |
| Control borders 3:1 | `--line-strong` 2.0 | inputs, language switch, ghost buttons: use #5f6b6f or lighter |
| Target size *new* (24px min; her rule 44px) | footer links 19px; some inline links 22px | padding to 44px on phones |
| Focus not obscured *new* | header can cover focused items | `scroll-padding-top` |
| Focus visible | Ice ring exists | check the stamps, film strip, tabs |
| Keyboard | film strip arrows work; stamps are buttons | test full pages with Tab only |
| Reduced motion | rules exist | recheck new film drift and stamp flip (done for flip) |
| Language of parts | Bangla switches `lang` on `<html>` | English-only bits in Bangla mode (tagline, handles) get `lang="en"` |
| Zoom 200% / text spacing | not tested | test 320px width and 200% zoom, no lost text |
| Screen reader names | stamps, film frames, profile picture button | the profile button says "My account" (done); film frames keep their alt text |
| Accessible authentication *new* | Turnstile check, no puzzles | fine; allow password managers (autocomplete attributes) |
| Consistent help *new* | contact link in footer on every page | keep it in the same place on account pages |
| Redundant entry *new* | team join flow | never ask players to type what the site already knows |
| Status messages | form errors | announce with `role="status"` / `aria-live` (check all forms) |
| Colour not the only cue | badges | shapes plus words (section 6) |

Tools: axe scan (0 issues on 29 Nov; rerun), `scripts/site-tests/*`, the text-cut finder used on
2 Dec (rebuild from the notes in this plan if needed: compares each text box with the box that
paints it), and a real phone with TalkBack on.

---

## 10. Speed for Bangladesh phones (cheap Android, mobile data)

- **Bangla file on every page** (224 KB): split `js/lang-site.js` per page, or load it only when
  Bangla is chosen (keep English instant; show Bangla after a short load with no flash).
- **My account:** (pattern done 14 Dec: 50 KB WebP) `assets/lineart/pattern.svg` 236 KB: simplify the paths or turn it into a
  small WebP; load the phone-number library (175 KB) only when the profile form opens.
- **Photos:** serve 2 sizes (phone and laptop) with `srcset`; target under 120 KB each for the
  big ones; the Futsal page photos are 150 to 244 KB.
- **Home:** 51 files; the film strip loads frames as they come close (done); check the hero image
  size for phones.
- **Fonts:** already self-hosted; check that only the used weights load on each page.
- **Caching (done 14 Dec for fonts, photos, line art):** long cache times for photos, fonts and versioned scripts in `vercel.json`
  (then run `scripts/build_host_files.py`).
- Measure before and after with Lighthouse on a "slow 4G" phone profile.

---

## 11. Search, sharing, AI answers

- Structured data on the pages that lack it (About = organisation, Rules/Register = web pages,
  each season = `SportsEvent`).
- Bangla pages with their own addresses and `hreflang` (bigger job; after the Bangla is read).
- Share images exist per page (`assets/og/`); remake when headings change ("Find your game").
- Titles in one order: "Page | Obsidian Cup" everywhere. **Done 14 Dec, with structured data on About, Rules, Register, Fixtures, Stories.**
- After the domain: update `site.json` with `scripts/move_site.py`, Search Console, sitemap.

---

## 12. Processes and mechanics (sign-up to match day)

Check each step end to end in the test setup, then once on the live site with a test account:
1. **Sign-up:** account, agreements, sports, required details, level, played before. Count the
   screens and taps; remove any question the site does not use yet.
2. **Team:** create team, share link (WhatsApp share button with the text already written),
   join, captain removes a player, lists lock 5 days before.
3. **Payment:** one official bKash number (owner), transaction ID entry, organiser ticks
   "received", 48-hour release, waitlist offer 24 hours. Show the deadline as a clock time in
   Bangladesh time ("pay by 9:00 pm, 12 Jan"), not "48 hours".
4. **ID check and match day:** organiser page queues, gate check with the profile photo.
5. **Emails:** wording first (owner), then switch to live; each email has a Bangla version.
6. **Organiser page:** same accessibility and tap-size checks as the public pages.
7. Open "Must" items in `docs/REGISTRATION-WHAT-IF-AUDIT.md`: go through the list and mark each
   done or not; build what is missing before registration opens.

---

## 13. Final checks before "live"

- All suites: `account-flows`, `team-checks`, `admin-checks`, `events-checks`, `more-checks`,
  `signup-checks`, `motion-checks`, `bn-gaps` (server on `localhost:8765`).
- Viewports 375 and 1280, English and Bangla, showy and calm motion, reduced motion.
- axe scan 0 issues; no text cut at the top; no sideways scroll.
- Owner checks on her own phone: Home, My account (badges, card tilt), Team, menu.

---

# Part B: second review (another session, 2 Dec 2026), merged in

The owner brought a second review written the same day. Its items are kept here as written;
where it overlaps Part A, both say the same thing and either can be followed. Its measurements
were taken with an axe scan and a layout-shift check on a local copy with a fake database.

**Merged run order (both parts):** B1 (must fix before registration) and B6 (procedures) come
first because they touch money and data; then Part A batches A to F, folding in B2 (accessibility),
B3 (page jumps and speed) and B5 (design harmony); B4 (words and Bangla) runs alongside; the test
gate B7 runs after every batch; ask the owner B8's questions ONE at a time, merged with Part A
section 1 (do not ask the same thing twice).

## B0. Where the site stands today (measured 2 Dec on a local copy, fake database)

| Check | Result |
|---|---|
| Accessibility scan (axe-core 4, WCAG 2.0 to 2.2 AA + best practice), 15 pages, EN laptop + BN phone | **0 issues on 14 pages**; Past seasons: 2 (no main landmark, content outside landmarks) |
| Broken links | 0 of 14 |
| Page jumps while loading (layout shift, good < 0.1) | Legal **0.59 (EN laptop) / 0.73 (BN phone)**; Home BN phone **0.42**; Questions EN laptop **0.20**; Rules BN phone **0.18**; all others ≤ 0.06 |
| Text under 12px | flagged on Home (B/I elements), Tournaments, Volleyball (spans), My account (4 elements) |
| Bangla gaps (English left in Bangla mode) | only the tagline "Carved by legacy, crowned in obsidian" and names (names are fine) |
| Weight, phone, first load | Home **1.5 MB / 45 requests** (images 971 KB); My account **907 KB of JavaScript**; Volleyball 807 KB; Rules 581 KB |
| Biggest files | `js/lang-site.js` **229 KB** (the Bangla dictionary, loaded on every page even in English), `js/account.js` 87 KB, `js/oc-accounts.js` 82 KB |

Why weight matters here: Bangladesh is ranked 91st of 103 countries for mobile internet speed
(World Bank, Feb 2026 data), one test service puts the median download at 13.2 Mbps, and
Android is about 91% of phones. Assume a mid-range Android on a busy 4G connection.

---

## B1. Must fix before Season 5 registration opens (trust, money, data)

1. **Full dry run ("mock season") end to end**, with 3 test teams and test accounts on the
   real site: sign up -> ID check -> start team -> join by link -> pay (test transaction ID)
   -> organiser marks received -> team confirmed -> list published. Time every step on a phone.
   Write down each confusing moment. Research: testing the whole flow yourself, on a phone,
   is the step organisers skip most. Done when: a first-time player finishes sign-up in
   under 5 minutes, and a captain finishes team + payment in under 10.
2. **Email capacity before the rush.** Supabase's built-in sender has low hourly limits.
   Switch confirm-email / reset-password to her own SMTP (Gmail app password or a free
   transactional sender) and send a test. Done when: 20 sign-ups in 10 minutes all get mail.
3. **Database plan for the season.** On the free Supabase plan, projects pause after a week of
   no activity and there are no daily backups. Decide: Pro ($25/month) during registration
   and tournament months (daily backups, no pausing). Check how to export a backup on free.
4. **One official bKash number + Season 5 set up in Tournaments** (owner). Nothing can be
   paid until this exists. Check the payment screen shows: price for today, the deadline,
   what the fee includes, and the refund rules in short (with a link to the full policy).
   Research: families pay more confidently when they see what the fee includes and the
   refund terms before paying.
5. **Migrations 023, 024, 025**: confirm she ran them (handover asks). If not, give raw links.
6. **Second organiser account** with two-step login, so the site does not depend on one person.
7. **Payment Policy 1.2 in the database**: run `supabase/seed/legal_documents.sql` again (or
   the matching migration) so captains accept 1.2, not 1.1. Check the team screen shows 1.2.
8. **Things that expire**: GitHub email token in Supabase Vault (29 Nov 2027),
   `/.well-known/security.txt` (renew before 1 Nov 2027), Apple developer fee if the app ships.
   Put all three in her calendar.
9. **done 14 Dec: docs/REGISTRATION-DAY-PLAN.md** **Registration-day emergency plan** (one page in docs): if the site or database is down,
   what she posts on Instagram (ready text EN + BN), who checks what, how slots stay fair
   (first verified payment still wins; timestamps come from the database).

## B2. Accessibility (aim: WCAG 2.2 AA, checked by hand where tools cannot)

Automated tools only catch part of WCAG 2.2: target size and some of "focus not obscured".
The rest needs a person, so each item says how to check.

1. **done (checked 7 Dec, axe 0 issues)** **Past seasons**: wrap the content in `<main>` (fixes both scan issues). Re-run axe.
2. **Text under 12px**: find each flagged element (film-strip frame numbers on Home, spans on
   Tournaments/Volleyball, 4 on My account). Make them ≥ 12px or mark them decorative
   (`aria-hidden`) if they carry no meaning. Profile rule: nothing under 12px.
3. **Focus not obscured (2.4.11)**: Tab through every page; the sticky menu bar must never
   cover the focused element. Fix with `scroll-padding-top` = menu height on `html`.
4. **Dragging movements (2.5.7)**: every swipe/drag/tilt needs a button or tap alternative:
   badge stamps (tap to flip: check keyboard Enter/Space too), the photo film strip, the ID
   card tilt (must be optional decoration), any swipeable rows. Check with keyboard only.
5. **Target size (2.5.8 AA = 24px; profile rule = 44px)**: scan passes; spot-check new parts
   (badges, film strip, organiser tables, team squad buttons) at 375px.
6. **Accessible authentication (3.3.8)**: password fields allow paste and password managers;
   player-code login stays as the no-memory option; Turnstile must not ask a puzzle.
7. **Redundant entry (3.3.7)**: team registration must never ask for what the profile already
   has (name, DOB, phone). Walk the team flow and list any repeated question.
8. **Consistent help (3.2.6)**: the contact/help link sits in the same place on every page
   (footer + My account). Check the organiser page too.
9. **Screen reader pass (manual, 20 minutes)**: TalkBack on Android (most players use
   Android) through sign-up, join team, enter transaction ID. Every button has a clear name,
   errors are read out, status changes ("Paid", "Confirmed") are announced (aria-live).
10. **Motion**: everything moving (ribbons, partner strip, film strip, gliding underline,
    headings filling with light, photo depth, sketches drawing, count-ups, gyroscope tilt)
    stops under reduced motion. Run `motion-checks.js`, then check the gyroscope separately.
11. **Colour**: check Amber (#f2b84b) and Mist (#a7b0b2) text on every background they appear
    on (≥ 4.5:1 for small text). Check the badge stamps' locked state is not colour-only.

## B3. Page jumps and speed (aim: every page < 0.1 shift; phones load fast on slow 4G)

1. **done 7 Dec (now < 0.1)** **Legal page (0.59 to 0.73)**: the document is fetched and dropped in, pushing the footer.
   Reserve space (min-height ≈ one screen) and show the table of contents skeleton while loading.
2. **better, not done (14 Dec: about 0.16)** **Home in Bangla on phones (0.42)**: `.g-wrap` sections move at 0.2 to 0.5 s; likely the
   Bangla font or the copied moving strips (ribbon/partner strip) being built after first paint.
   Reserve their height in CSS; build copies before showing.
3. **Questions (0.20 laptop) and Rules (0.18 Bangla phone)**: the drawing art (`.br-art`,
   `m-draw`) appears late and pushes text. Give the art a fixed box (aspect-ratio).
4. **done 14 Dec** **Bangla dictionary on every page (229 KB)**: load `lang-site.js` only when Bangla is
   chosen (or split by page). English visitors save ~229 KB on every page.
5. **My account JavaScript (907 KB)**: check what is in it (database library, card, badges,
   ID card); load the full-screen ID card, story-image maker and badges only when opened.
6. **partly done 14 Dec (phone copies in assets/photos/xs; hero not changed)** **Home images (971 KB)**: serve phone-sized versions (`srcset`) for the opening photo,
   film strip and partner logos; lazy-load everything below the first screen.
7. **Budget to keep from now on**: public page ≤ 800 KB first load and ≤ 30 requests on a
   phone; My account ≤ 500 KB of JavaScript before the user opens extras. Add the weight
   check (`/tmp` script from this session) to `scripts/site-tests/` as `weight-checks.js`.
8. **Test like a player**: Chrome DevTools "Slow 4G" + 4x CPU slowdown, 390px wide, Bangla on.

## B4. Words and Bangla

1. **Tagline**: decide with her (section 8): keep "Carved by legacy, crowned in obsidian" in
   English in both languages as a brand line, or write a Bangla line with the same idea.
2. **Finish the Bangla rework** with `docs/translation/BANGLA-VOICE.md`: account pages
   (~376+ lines, plus everything added since: teams, payments, badges, ID card, levels),
   then emails. Run `bn-gaps.js` on every page and the account in each section.
3. **One voice check across English**: buttons are verbs, no "Submit/OK", same word for the
   same thing everywhere (Season vs আসর, organisers not committee, "Girls' futsal").
4. **Owner read-through**: she reads each page once in Bangla on her phone (one page a day,
   one question at a time), because Claude wrote most of it.

## B5. Design: harmony and "one big moment per page"

The public pages now have many moving effects. Research and the design guides agree: one
orchestrated moment per page lands better than many scattered ones.
1. **Motion inventory**: list every effect per page; keep one hero moment per page (Home:
   opening photo + Glimpse; season pages: season rail; Player stories: photo wall), make
   the rest still or subtle. Owner decides what stays (show a before/after video first).
2. **Two design systems on purpose**: public pages square ("bold sports"), My account rounded.
   Check the hand-off points (menu bar, buttons, focus rings, footer) look like one family.
3. **Type scale**: list every heading size in use; collapse to one scale (fewer sizes).
4. **Empty and waiting states**: every list (squad, payments, badges, honours, organiser
   queues) has a clear empty state with the next action, in both languages.
5. **Error states**: every form error says what happened and how to fix it, never blames the
   user; check payment errors (wrong transaction ID, duplicate ID, deadline passed).
6. **Phone first**: re-check every new screen at 375px in Bangla (longest words).

## B6. Procedures and mechanics (how the season actually runs)

Walk each of these as a story with test data; fix any gap in the site or the rules.
1. A player's ID is rejected two days before lists are published: what do they see, what
   does the captain see, can the team still be confirmed in time?
2. Two captains enter the same transaction ID: second one is blocked (single-use IDs); what
   does the message say; how does the organiser resolve a genuine mistake?
3. A captain pays the wrong amount (early price after the early deadline): what happens?
4. Slot released after 48 h unpaid while the captain is mid-payment: race condition check.
5. Waitlist offer at 11 pm with 24 h to pay: email arrives? reminder before expiry?
6. A player wants to switch teams after joining; a captain wants to leave their own team.
7. Hartal day: organisers postpone; how do all teams get told (email + Instagram)?
8. Refund within 5 days (policy 1.2): where does the organiser record it, who sends it?
9. Under-18 players: parent consent step (planned, not built): confirm it blocks the team
   from confirming until done, or decide it is not needed for Season 5.
10. After the season: results entered once -> honours, badges, Instagram post maker; ID
    photos deleted on schedule; check the deletion actually runs.
Add a simple funnel on the organiser page (no tracking, from the database): accounts created,
teams started, teams paid, teams confirmed. Research: most registration drop-off is invisible
unless starts and completions are counted.

## B7. Test gate (run after every batch; all must pass before pushing)

```
python3 -m http.server 8765    # repo folder
node scripts/site-tests/full-audit.js /tmp/oc-shots
node scripts/site-tests/account-flows.js /tmp/oc-shots
node scripts/site-tests/more-checks.js /tmp/oc-shots
node scripts/site-tests/motion-checks.js
node scripts/site-tests/signup-checks.js
node scripts/site-tests/team-checks.js
node scripts/site-tests/events-checks.js
node scripts/site-tests/admin-checks.js /tmp/oc-shots
node scripts/site-tests/bn-gaps.js
node supabase/tests/rls_test.mjs <repo>     # from a folder with @electric-sql/pglite
node scripts/email/sender_test.mjs
```
Plus (add to site-tests next week): axe scan of every page EN + BN, layout-shift check of
every page EN laptop + BN phone, weight check. Then the owner tests on ONE Android and ONE
iPhone: sign up, join a team, open the ID card, switch to Bangla.

## B8. Questions for the owner (ask ONE at a time, in this order)

1. Which bKash number is the official Obsidian Cup number? (blocks payments)
2. Season 5: dates, venue, categories and price deadlines (to set up in Tournaments).
3. Supabase Pro for registration + tournament months: yes? ($25/month base)
4. Domain: which name to buy on Cloudflare (guide her before she pays).
5. Did she run migrations 023, 024 and 025?
6. Who is the second organiser (for a second admin account)?
7. Tagline in Bangla: keep the English line, or a new Bangla line?
8. Motion: after the before/after video, which effects stay?
9. Parent consent for under-18s: needed for Season 5?

### Sources used by the second review

- W3C, What's New in WCAG 2.2: https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/
- CMU, list of the 9 new WCAG 2.2 criteria: https://cmu.edu/computing/dao/news/2023/nov/wcag-2.2.html
- Somerset playbook, 24px (AA) vs 44px (AAA) target size: https://playbook.somerset.gov.uk/accessibility/whats-new-in-wcag-2-2
- DEV (access-proof), what automated tools can catch: https://dev.to/lawebe/wcag-22-every-new-success-criterion-explained-36f4
- Financial Express, Bangladesh 91st of 103 for mobile speed: https://thefinancialexpress.com.bd/national/bangladesh-ranks-91st-in-mobile-internet-speed-says-wb
- SpeedOf.Me, median 13.2 Mbps: https://speedof.me/internet-speed/bangladesh
- StatCounter, Android 90.7% in Bangladesh: https://gs.statcounter.com/os-market-share/mobile-/bangladesh
- BSN Sports, the invisible registration funnel: https://www.bsnsports.com/learning-corner/articles/the-registration-funnel-nobodys-watching/
- Signature Locker, why people drop off / what the fee includes: https://signaturelocker.com/blogs/news/they-started-your-registration-form-why-didnt-they-finish
- TeamSnap, payment and refund terms up front; test your form: https://www.teamsnap.com/blog/general-sports/6-common-registration-traps-how-to-avoid-them
- TeamSnap, mock season: https://www.teamsnap.com/blog/clubs-leagues/5-must-haves-to-launch-registration-in-7-days-or-less-with-teamsnap-for-clubs-leagues-2
- Supabase pricing (free projects pause after a week; Pro from $25): https://supabase.com/pricing.md
