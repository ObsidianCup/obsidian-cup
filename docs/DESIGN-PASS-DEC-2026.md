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
