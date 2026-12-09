# Design pass, 9 Dec 2026

The owner asked: research creative, animated and 3D design; find flaws; keep the
monochrome theme but stop winners blending in; list design and functionality upgrades.
Nothing here is built yet. Samples first, then build on her "go". Once she picks,
this list joins the run order in `docs/PERFECTION-PLAN.md`.

## What the research says (short)

- **Monochrome sites create emphasis with a ladder of light, scale and material, not
  extra colours.** Brightest + biggest = most important; mid grey = supporting; dim =
  labels. Texture and sheen (polished, engraved, metal) add depth without adding hue.
  One accent colour, used rarely, marks the single most important thing.
  (HostAdvice "21 monochrome websites", Wix "17 black and white websites".)
- **2026 trends worth taking:** kinetic type (headlines that react to scroll), 3D used
  with a purpose, micro-interactions that give feedback, accessibility from the start.
  Trends to skip for us: heavy WebGL scenes, glass everywhere, neon "dopamine" colour.
  (Envato "Web design trends for 2026".)
- **Rules from award-winning scroll sites:** CSS scroll-driven animation (runs off the main
  thread), animate only transform/opacity, never hide content behind an animation, never
  hijack scrolling, load heavy parts last with a still fallback, let people pause anything
  that moves for more than 5 seconds, test on mid-range Android over 4G.
  (Cannyworx "Scroll animation website examples: 10 award winners"; Awwwards Sports and 3D
  collections, e.g. World Cup "The Immortals" 3D scroll, FIFA World Cup 2026 NYNJ.)
- **Our limits:** static site, no build step, phones on slow data in Dhaka, motion follows
  `.ux-profile.md` (calm and showy modes, everything off under reduced motion), no gold on
  the holo card (owner's wish).

## Flaws found (screenshots at 1280px and 390px)

1. **Winners blend in.** On Home and Past seasons, champion names, runners-up, MVPs and the
   team lists are all the same white on the same dark, in the same row style. The only
   difference is size. Nothing says "this team won".
2. **Every section heading shouts equally.** "Season 4 champions", "Glimpse of us", "Find
   your game", "Every season so far", "From sign-up to match day" and "Partners" are all the
   same giant size, so nothing is the main moment on the page.
3. **Faint outlined season numbers** (04, 03...) on the Every season list are close to invisible.
4. **Sketch drawings fight the text** on the champion columns and on the Find your game photo
   cards (lines run through the words).
5. **Big empty bands**: after the partners strip and before "Were you there?" on Home.
6. **Past seasons is one very long page** (7,500px on a laptop, 10,000px on a phone) with no
   way to jump to a season.
7. **Individual awards look like a spreadsheet**: same row for MVP and Best receiver; the
   MVP, the biggest individual honour, is not special.
8. **Phone Home starts with a lot of reading**: headline, two buttons, then the long Next up
   panel push the numbers and champions far down.

## Proposed fixes (ranked)

### A. Winners stand out, still monochrome (sample made)
- Champion card: a raised panel with a thin lit top edge, the name in a **polished
  "obsidian" sheen** (silver-white gradient with a slow light sweep, showy mode only),
  a small engraved trophy mark next to "CHAMPIONS".
- Runners-up step down: dimmer (about 60%), smaller, a small "2" mark.
- Sketch art dimmed so it sits behind the text.
- Same rule on Past seasons: champions get the panel, MVP row gets the sheen and the trophy
  mark, other awards stay plain, team lists stay dim. A player's own name on their award
  could later link to their public player card.
- Rule to keep: **sheen and trophy mark mean "won" and are used nowhere else.**

### B. One main moment per page
- Only one giant heading per page (Home: the hero). Section headings drop one size; the
  Season 4 champions heading keeps the big size because it is the second key moment.

### C. Motion with a purpose (all CSS, off in calm mode and reduced motion)
- **Kinetic headline**: section headings tighten letter spacing and brighten as they
  scroll into place (CSS scroll-driven animation, falls back to still text).
- **Champion reveal**: the sheen sweeps across a champion name once when it comes into view.
- **Every season as a timeline**: a thin line fills as you scroll down the list; the season
  number brightens when its row is in the middle of the screen (fixes flaw 3).
- **Light 3D, not WebGL**: the Find your game cards tilt slightly toward the pointer on a
  laptop (the same code as the holo player card, fixed first), flat on phones.
- **Film strip**: tap a frame to open it large, with the season on its edge print.

### D. Layout and functionality
- Past seasons: a sticky row of season chips (S4, FS1, S3, S2, S1) to jump; each season
  folds open, the latest open by default.
- Close the empty bands on Home; tighten spacing on phones.
- Phone Home: shorter Next up panel (title + one line + one link), numbers move up.
- Sketch art moves to the side of the photo cards, away from the text.
- Every season list: small VB / FS tags next to each number (already in the perfection plan).
- Later, with the database: "Hall of fame" view (every champion and MVP across seasons in
  one place), and a share card for winners ("Season 4 champions", made from the site).

## Not recommended
- Full 3D scenes (Three.js/WebGL): heavy on phones and slow data, little gain for results.
- Gold or bright colour for winners: breaks the monochrome theme; the owner chose no gold.
- Scroll-jacking or pinned sections: feel slow on a phone.

---

# Round 2 (9 Dec 2026): more research, measurements, "go the extra mile"

Owner: research more, include award-winning sites outside sport, do NOT rule out things she
said no to before (she may like them later), find what is probably not working, and add that
the profile does not show on the home page.

## Extra research
- **Awwwards Sites of the Year** (top of the list): Lando Norris (F1 driver: WebGL 3D, GSAP,
  gesture interaction, near-black #111112 with one loud accent #D2FF00), Messenger, Igloo Inc
  (3D, infinite scroll, transitions), Don't Board Me, Opal Tadpole (3D + photography +
  micro-interactions), Lusion v3, Noomo, Mana Yerba Mate, KPR, Persepolis Reimagined.
  Pattern: one dark base, ONE bold accent, motion that responds to the visitor, a strong
  "signature moment" on the first screen.
- **Page transitions** (CSS-Tricks, MDN, cssawwwards 2026 guide): cross-document view
  transitions work on plain multi-page sites with CSS only (Chrome/Edge, Safari 18.2+). Our
  site has the basic whole-page fade; it can do **shared elements** (logo stays put, a team
  name or photo grows into the next page).
- **Micro-interactions** (Enstacked 2026, Amicro): magnetic buttons, hover glow, skeleton
  screens instead of spinners, instant feedback on forms, 150–300 ms timing.
- **Tournament software** (Tournify, Scoreholio, Torneo, SportsPlus comparison): what players
  expect from a tournament site: live scores, brackets, match schedule per team, follow a
  team, results as they happen, team pages.

## Measured problems (phone on slow 4G, mid-range CPU, axe accessibility scan)

| Page | Fully loaded | Main content shown (LCP; good is under 2.5 s) | Data | Layout jump (CLS; good under 0.1) |
|---|---|---|---|---|
| Home | 11.6 s | 3.5 s | 2.1 MB, 48 files | 0.07 |
| Futsal | 5.4 s | **5.0 s** | 0.9 MB | 0 |
| Player stories | 7.0 s | 3.9 s | 1.2 MB | 0.01 |
| Past seasons | 5.6 s | 3.4 s | 1.0 MB | 0.01 |
| Questions | 3.8 s | 2.1 s | 0.6 MB | **0.10** |
| My account | 7.9 s | **6.3 s** | 1.4 MB | 0 |

- **Bangla translations (224 KB) load on every page, even in English.** Biggest single file.
- **Home loads about 20 photos far below the first screen** right away (film strip, photo wall).
- Phone photos are about 100 KB each; modern formats and right-sized versions would be ~40 KB.
- Line drawings are 80–240 KB each as SVG.
- Questions page jumps slightly while loading (0.10).
- Accessibility scan: clean on every page except one small landmark warning on Home. Good.
- No web app manifest: "Add to home screen" on Android gives a plain bookmark, not an app icon
  with the dark theme.

## Probably not working / could be a problem
1. **Profile does not show on the home page.** Logged in, the menu bar shows only a letter in
   a circle, never the player's photo, and only if they opened My account on this device
   before. The home page itself does not change for a logged-in player (no name, team, or
   "your next step").
2. **Bangla bug:** a logged-in player reading in Bangla sees "Open my account" in English on
   the home page, and the account button's label is English for screen readers.
3. Every page heading shouts at the same size (from round 1).
4. Winners blend in (round 1, sample made).
5. Home is heavy for phones on mobile data (above).
6. Past seasons is very long with no jump links (round 1).
7. Nothing to come back for between seasons: no countdown, no "follow my team", no news.
8. Fixtures page is empty between seasons; no plan for live scores on match day.
9. Google does not list the site yet (on hold; steps in chat 8 Dec).

## Ideas, including ones the owner said no to before (all options, her choice)

**Signature moments**
- **3D trophy** on Home or Past seasons: a real 3D Obsidian Cup trophy that turns with the
  mouse or phone tilt (WebGL, loads after the page, still image fallback). Previously not
  recommended for weight; possible if loaded last and skipped on slow phones.
- **One bold accent for winners only** (like Lando Norris's single neon): gold, or the
  existing amber, used ONLY for champions and MVPs. She said no gold on the holo card before;
  could be an option for winners.
- **Polished silver sheen** for winners, staying monochrome (the round 1 sample).
- **Kinetic hero headline**: letters react to the mouse or tilt, settle on scroll.
- **Match-day mode**: on tournament days the home page turns into a live board (scores,
  next match, court), driven by the organiser page.

**Feel**
- Shared-element page transitions: logo stays still between pages; tap a season and its
  title grows into the Past seasons page.
- Magnetic main buttons and a soft glow under the pointer on cards (laptop only).
- Frosted-glass panels for the Next up box and menu (was avoided as "AI slop"; can be done
  subtly).
- Optional custom cursor (a small volleyball) on laptop, off for accessibility settings.
- Gentle sound on the badge flip and trophy, off by default (very optional).
- Grain/film texture on photos to match the film strip.

**Useful features**
- Player photo in the menu bar; a "Hi, <first name>" strip on Home with the player's team,
  missing steps (photo, ID check) and the next season.
- Hall of fame: every champion and MVP across seasons, filter by sport.
- Team pages: roster (first names or opt-in), seasons played, results.
- Bracket and schedule view for the season, then live scores on match day.
- Countdown to Season 5 once dates are set; "Add to calendar".
- Share cards: "Champions" and "MVP" images players can post on Instagram.
- Install as an app (manifest + icon), works offline for the player card.
- Search across seasons, teams and players.

**Speed fixes (no visible change)**
- Load Bangla text only when Bangla is chosen.
- Lazy-load the film strip and photo wall; serve smaller AVIF/WebP per screen size.
- Compress the line drawings.
- Fix the Questions page jump.
