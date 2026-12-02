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

Already on the work branch, not live yet (2 Dec): text no longer cut at the top, "Find your game"
heading, badge counter fix. Publish with batch A.

---

## 1. Decisions the owner must make first

1. **Corners on public pages.** `.ux-profile.md` (29 Nov) says square on public pages; the handover
   (30 Nov) says "soft corners everywhere, her choice A". Today the site mixes both (square menu,
   soft photos). Pick one rule: (a) soft corners everywhere, (b) square public pages, rounded account.
2. **All caps.** Her profile bans all-caps text, but recent work uses it on purpose: the film edge
   print ("OBSIDIAN CUP"), "EARNED/LOCKED" on the badge backs, "NOT YET". Keep as a deliberate retro
   detail, or switch to small sentence case?
3. **My account tabs** (section 5): agree the five tabs and the bottom tab bar on phones.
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

### Holographic card feels rough (owner, 2 Dec: "rusty on laptop, touch maybe rusty on phone")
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
- **"Next up" box** sits on top of the player in the photo and is hard to read: put it in a solid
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
  phones: save stories to the database instead.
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
- **My account:** `assets/lineart/pattern.svg` 236 KB: simplify the paths or turn it into a
  small WebP; load the phone-number library (175 KB) only when the profile form opens.
- **Photos:** serve 2 sizes (phone and laptop) with `srcset`; target under 120 KB each for the
  big ones; the Futsal page photos are 150 to 244 KB.
- **Home:** 51 files; the film strip loads frames as they come close (done); check the hero image
  size for phones.
- **Fonts:** already self-hosted; check that only the used weights load on each page.
- **Caching:** long cache times for photos, fonts and versioned scripts in `vercel.json`
  (then run `scripts/build_host_files.py`).
- Measure before and after with Lighthouse on a "slow 4G" phone profile.

---

## 11. Search, sharing, AI answers

- Structured data on the pages that lack it (About = organisation, Rules/Register = web pages,
  each season = `SportsEvent`).
- Bangla pages with their own addresses and `hreflang` (bigger job; after the Bangla is read).
- Share images exist per page (`assets/og/`); remake when headings change ("Find your game").
- Titles in one order: "Page | Obsidian Cup" everywhere.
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
