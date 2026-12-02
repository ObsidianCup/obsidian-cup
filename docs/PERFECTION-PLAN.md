# Perfection plan: Obsidian Cup website (checked 2 Dec 2026, run in the week of 7 Dec)

Owner's ask (2 Dec): "an extreme overthinking session on all the procedure and mechanics,
UI/UX, accessibility, user interface, design... then we run it all at once next week."
This file is that session. Next week: work top to bottom, one batch per commit, run the
test gate after each batch, and give the owner ONE question at a time from section 8.

---

## 0. Where the site stands today (measured 2 Dec on a local copy, fake database)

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

## 1. Must fix before Season 5 registration opens (trust, money, data)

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
9. **Registration-day emergency plan** (one page in docs): if the site or database is down,
   what she posts on Instagram (ready text EN + BN), who checks what, how slots stay fair
   (first verified payment still wins; timestamps come from the database).

## 2. Accessibility (aim: WCAG 2.2 AA, checked by hand where tools cannot)

Automated tools only catch part of WCAG 2.2: target size and some of "focus not obscured".
The rest needs a person, so each item says how to check.

1. **Past seasons**: wrap the content in `<main>` (fixes both scan issues). Re-run axe.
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

## 3. Page jumps and speed (aim: every page < 0.1 shift; phones load fast on slow 4G)

1. **Legal page (0.59 to 0.73)**: the document is fetched and dropped in, pushing the footer.
   Reserve space (min-height ≈ one screen) and show the table of contents skeleton while loading.
2. **Home in Bangla on phones (0.42)**: `.g-wrap` sections move at 0.2 to 0.5 s; likely the
   Bangla font or the copied moving strips (ribbon/partner strip) being built after first paint.
   Reserve their height in CSS; build copies before showing.
3. **Questions (0.20 laptop) and Rules (0.18 Bangla phone)**: the drawing art (`.br-art`,
   `m-draw`) appears late and pushes text. Give the art a fixed box (aspect-ratio).
4. **Bangla dictionary on every page (229 KB)**: load `lang-site.js` only when Bangla is
   chosen (or split by page). English visitors save ~229 KB on every page.
5. **My account JavaScript (907 KB)**: check what is in it (database library, card, badges,
   ID card); load the full-screen ID card, story-image maker and badges only when opened.
6. **Home images (971 KB)**: serve phone-sized versions (`srcset`) for the opening photo,
   film strip and partner logos; lazy-load everything below the first screen.
7. **Budget to keep from now on**: public page ≤ 800 KB first load and ≤ 30 requests on a
   phone; My account ≤ 500 KB of JavaScript before the user opens extras. Add the weight
   check (`/tmp` script from this session) to `scripts/site-tests/` as `weight-checks.js`.
8. **Test like a player**: Chrome DevTools "Slow 4G" + 4x CPU slowdown, 390px wide, Bangla on.

## 4. Words and Bangla

1. **Tagline**: decide with her (section 8): keep "Carved by legacy, crowned in obsidian" in
   English in both languages as a brand line, or write a Bangla line with the same idea.
2. **Finish the Bangla rework** with `docs/translation/BANGLA-VOICE.md`: account pages
   (~376+ lines, plus everything added since: teams, payments, badges, ID card, levels),
   then emails. Run `bn-gaps.js` on every page and the account in each section.
3. **One voice check across English**: buttons are verbs, no "Submit/OK", same word for the
   same thing everywhere (Season vs আসর, organisers not committee, "Girls' futsal").
4. **Owner read-through**: she reads each page once in Bangla on her phone (one page a day,
   one question at a time), because Claude wrote most of it.

## 5. Design: harmony and "one big moment per page"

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

## 6. Procedures and mechanics (how the season actually runs)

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

## 7. Test gate (run after every batch; all must pass before pushing)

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

## 8. Questions for the owner (ask ONE at a time, in this order)

1. Which bKash number is the official Obsidian Cup number? (blocks payments)
2. Season 5: dates, venue, categories and price deadlines (to set up in Tournaments).
3. Supabase Pro for registration + tournament months: yes? ($25/month base)
4. Domain: which name to buy on Cloudflare (guide her before she pays).
5. Did she run migrations 023, 024 and 025?
6. Who is the second organiser (for a second admin account)?
7. Tagline in Bangla: keep the English line, or a new Bangla line?
8. Motion: after the before/after video, which effects stay?
9. Parent consent for under-18s: needed for Season 5?

---

Sources used for this plan (2 Dec 2026):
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
