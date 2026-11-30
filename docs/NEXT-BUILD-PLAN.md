# Next build plan (agreed with the owner, 30 Nov 2026)

Everything below was approved ("everything else is a good go"). Design work:
sample first (screenshots), live only after her yes. Build in this order.

## 1. Played before (sign-up step + My account)

Purpose line shown to the player: "This builds your complete Obsidian profile:
every season, team and award in one place."

1. "Have you played Obsidian Cup before?" Yes / No.
2. Sport: Volleyball / Futsal / Both.
3. Seasons, each with its date and venue so players are sure:
   - Volleyball Season 1, Obsidian Volleyball Cup: 11 and 12 January 2026, DBox Sports Complex
   - Volleyball Season 2, All Stars Cup: 6 and 7 February 2026, National Volleyball Stadium
   - Volleyball Season 3, Super Cup: 3 and 4 April 2026, National Volleyball Stadium
   - Futsal Season 1, Obsidian Futsal Cup: 23 June 2026, JAFF Arena, Bashundhara
   - Volleyball Season 4, Obsidian Volleyball Cup: 1 to 4 July 2026, National Volleyball Stadium
4. Team for each ticked season: picked from the real team list (Season 4 lists still
   missing: U19 boys and girls open age; until then "My team is not listed" + name box).
5. Award won (optional): picked from that season's real award list.
6. "Not sure? Ask us on Instagram or email us" with links (@obsidian.volleyball,
   @obsidian.futsal, email).

Checking: every answer is "waiting" until an organiser taps approve or reject on the
organiser page. Organisers can also give a season, team or award to a player directly.
Database: player can only add "waiting" rows for themselves; only organisers approve
(RLS + security definer functions). Only approved rows show anywhere.

## 2. Player profile, the "wow" part
- Career timeline (season, team, result, awards, verified ticks).
- Trophy cabinet (champion, runner-up, MVP, best spiker / setter / receiver).
- Badges: OG (played Season 1), veteran (2, 3, 4 seasons), Founding player (account
  made before Season 5 registration opens; never given later).
- "Welcome back, Season 3 champion".
- Holographic card (tilt + shine); gold / rare edition for champions and award winners.
- Phone: the card fills the screen; tap it to open the full-screen ID card.
- "Save my card" as a story-sized image (player picks what shows).
- Lifetime player number.
- Badges pop the first time they are earned.

## 3. Match-day check-in (replace the live colour card) - owner to choose
See the proposal in chat 30 Nov: scan at the gate, photo from the database, one tap
"Let in", saved with the time; team check-in with the captain; wristband after check-in.

## 4. Player comfort
- Card opens without internet (add to home screen).
- "My next match" on Fixtures + Add to calendar.
- What to bring + venue map on match day.
- "Remove me from a photo" button.
- Clear status messages (team confirmed, payment received, waitlist).
- Reminder emails. Parent page in plain words.

## 5. Marketing
- Founding player badge (urgency before Season 5).
- Every shared card / Wrapped / trophy carries the logo and address.
- Link previews for WhatsApp / Messenger (a share image per page).
- School and college board (counts only, schools with 5+ players, no names).
- Instagram post maker on the organiser page (awards, champions) in her style.
- "Tell me when Season 5 opens" email list; countdown once the date is fixed.
- Sponsor page with real numbers.
- "We're in Season 5" team poster.
- Video highlights from her own Instagram, self-hosted.
- Reel / post: "What is Obsidian Cup?" (HyperFrames, after the domain is bought so
  the address is final).
- After Season 5: Obsidian Wrapped, Hall of Fame.

## 6. Animations (public pages)
Sketches draw themselves, scoreboard numbers, headline rises in, team-name band,
light sweep on champions, season timeline, smooth page changes, full-screen photos,
fixtures bracket that draws itself, Register bar. All off under reduced motion; light
on phones.

## 7. Harmony (owner: "make sure everything is harmonised")
One shape rule for the whole site, the same on public pages, My account and the
organiser page (today: square menu buttons next to rounded account cards, pill badges
that wrap, "we crop it to a square" text). Sample both options first.

## Skipped on purpose
3D ball, custom cursor, sounds, long intro screen, Instagram embed, public score
ranking, player chat, photo tagging by players.

## 8. Age and level: no disputes on match day (owner, 30 Nov 2026)
Goal: settle age and level BEFORE match day. Not needed: gate scanning, QR,
check-in log, wristbands. Match day: if asked, organiser opens the player on a
phone: photo + "ID checked, age 17".

Owner's decisions:
- Amateur = school, college or high-school level; never played in official national tournaments.
- District and divisional players: usually allowed in boys categories.
- Never allowed, any category or age group: active national team players.
- Not allowed: current players of service and department teams (Army, Ansar, Titas,
  Turag and similar).
- U23 / other age categories: decided per tournament.
- Clauses: organisers try their best to check; raise any problem before the complaint
  deadline; after it we cannot take complaints, except with solid proof and only if
  it does not disrupt the matches, at the organisers' judgement.

Build: ID photo upload in My account, organiser approves, DOB locked, ID photo
deleted after checking; database refuses a player too old for a category; only
checked players on final team lists; public team lists + complaint deadline;
"my age and level are true" tick when joining a team; level list in the database
becomes the owner's levels.

Draft Rules text and open questions: in chat 30 Nov (waiting for her answers).

### Levels from real Bangladesh volleyball (researched 30 Nov 2026)
Structure found: Bangladesh Volleyball Federation runs the national teams (camps at
BKSP), Premier / First / Second Division leagues (Premier 2020: Titas Club, PDB, WDB,
BGB, Police, Wari, Bangladesh Jail, Azad SC, Dhaka Sabuj, Ansar), and the National
Championship (service teams + district teams, e.g. 2025: Navy, Police, PDB, Ansar &
VDP, Air Force, Rajshahi district; women: Police, Ansar & VDP).
Owner 30 Nov: boys = amateur + district/divisional at any age; girls = strictly
amateur in most cases; never: active national team, active league club players, all
Army/defence/service team players. Birth registration number check: age categories only.
Draft levels and open questions in chat 30 Nov.
Owner 30 Nov (later): divisional players allowed in boys; BKSP volleyball students
not allowed in U19, allowed in open-age categories if they meet that category's
other rules; National School Games / inter-school / inter-college = still amateur;
futsal is girls only, so amateur only.

### Status 30 Nov (late)
Built on the branch (not live): player card holo tilt + shine, gold / silver edition from
approved titles and awards, full-screen ID card (tap on phones, "Show my ID card"), card fills
the phone screen, trophy cabinet, OG / Veteran / Founding player badges.
Waiting for the owner: shape style for the whole site, A = soft corners everywhere or
B = square everywhere (photos of people round in both). Samples were made by adding CSS on
top of the pages (scratchpad harmony.js), nothing in the site yet.
Next after her choice: apply the shape, then the public-page animations (sketches draw
themselves, scoreboard numbers, headline rises in, smooth page changes), then "Save my card".
Owner 30 Nov (later): no gold or silver card editions; trophies redesigned as Honours tiles;
"girls only" wording replaced by "girls' futsal" everywhere; shape style A (soft corners
everywhere) applied. Animations added to showy motion: sketches draw in from the top,
scoreboard numbers count up, opening headline rises in, smooth page changes (View
Transitions). All off under reduced motion. Next: "Save my card" image, then go-live list.

### Added to the plan (owner, 30 Nov 2026)
- Happy birthday emails: one email on the player's birthday (Dhaka date), from the email job,
  in the player's language. Built later; needs her wording yes. Under-13s without guardian
  consent get none (the database holds no email contact for them beyond the login).

### From her old Fillout registration forms (30 Nov 2026; templates only, no player answers)
- Added: Fire Service to the not-allowed service teams (her girls and futsal forms).
- Futsal rules exist in the OFC form (10-12 players, 6-a-side with goalkeeper, rolling subs,
  15-minute group matches, 22-minute final, kick-ins, cards): offer to put them on the Rules page.
- Volleyball format in the S4 forms (best of 3, 25/25/15, match points 3-0 / 2-1, tiebreakers,
  2 timeouts, 6 subs): offer for the Rules page.
- Differences to ask about: S4 U19 used birth year (born on or after 1 Jan 2007), S3 interschool
  used age on the first day; S4 forms banned former senior national players for good (now: 2-year
  rule); forms said 15 minutes late = forfeit (Rules page: 15 min, first set lost, 15 more, walkover);
  form refunds 50% up to 24 h before (Payment Policy 1.2 differs).
- bKash numbers in the forms are payment numbers: never put them in the repo.

## 9. The whole system, automated (planned 30 Nov 2026; full report given in chat)
Goal: replace Fillout, Zite, the notebook and personal bKash numbers with one flow on the site.
1. Player account (done) -> 2. captain creates the team on the site, shares one link ->
3. players join; eligibility, age, level and ID are checked by the database (done) ->
4. captain pays to ONE official Obsidian Cup bKash account, enters the transaction ID on the site;
   early / regular / late price worked out from the date ->
5. organiser ticks "received" on the organiser page (later: bKash payment gateway does it) ->
6. team confirmed automatically when paid and every player is ready (done in the database) ->
7. scheduled jobs: release unpaid slots after 48 h, offer slots to the waitlist (24 h),
   publish team lists 5 days before, close complaints 48 h before, reminders by email ->
8. fixtures generated, scores entered on the organiser page, standings with the tiebreak rules ->
9. awards entered once -> appear in players' Honours, Instagram post maker, Wrapped emails.
Automated emails: team invite, joined, payment due / received, slot released, waitlist offer,
lists published, complaint window closing, match-day schedule, results, birthday.
Build order: teams + payments page -> scheduled jobs -> fixtures and scores -> results to profiles.
Owner to do: one official bKash merchant (or personal "Obsidian Cup only") number, second organiser
account with two-step login, domain on Cloudflare, delete old Fillout/Zite ID photos.
