# Legal, privacy, Google, maps and security check (9 Dec 2026)

Owner asked: check legalities, privacy, cookies, Google visibility, venue maps, site and user
security ("strongest"), and what vibe-coded sites usually miss. Nothing built yet; this is
the list to work from after the first three (profile photo + Hi strip, Bangla bug, speed).
No lawyer advice (owner cannot afford one): this is plain-words research, not legal advice.

## Sources
- Bangladesh Personal Data Protection Ordinance 2025 (No. 61 of 2025), now the Personal Data
  Protection Act 2026: BD Advocacy compliance guide (Dec 2026), Mahbub Law highlights,
  DataGuidance, ordinance text (dpo-india mirror).
- Vibe-coding security: Reflektlab "Vibe coding security checklist 2026", Stingrai "24 checks
  for AI-built apps", Arvind Verma "Supabase security checklist" (Nov 2026), Supabase
  production checklist and backups docs, OWASP Top 10:2025 (broken access control first).

## Already strong (checked, keep it this way)
- No secret keys anywhere in the code or the git history (scanned every commit).
- Row Level Security on all 24 database tables; 337 database tests check who can see what.
- ID photo and profile photo storage is private, with size and file-type limits.
- Strict security headers: Content-Security-Policy (no inline scripts, no inline event
  handlers, no framing), HSTS preload, nosniff, DENY framing, Permissions-Policy, COOP.
  Even if a name contained code, the browser would refuse to run it.
- Libraries are stored on the site itself with checksums (supabase-js 2.118.0, marked,
  libphonenumber), not loaded from other sites.
- Cloudflare Turnstile bot check and a login rate limit on code login; organiser two-step.
- ID numbers are not kept: deleted after the check, only a one-way fingerprint stays.
- Privacy policy 1.4 lists data, purposes, Singapore storage, retention, rights, 30-day
  replies, breach promise; guardian consent for under-18s; delete account (14 days).
- No cookies on public pages; Google Analytics is switched OFF (and would respect
  Do Not Track / Global Privacy Control). security.txt exists.
- Accessibility scan almost clean (see design pass).

## Problems found (most important first)

### 1. No database backups (biggest risk)
The free Supabase plan has no restorable backups. Supabase itself recommends free projects
export their data regularly. One bad mistake, a bug or a hacked account and every player
account, team and payment record is gone. Backups also do not include photos in storage.
**Fix:** a weekly automatic encrypted export (GitHub Action with a database password kept in
GitHub secrets, file encrypted before upload, kept privately, never in the public repo), or
Supabase Pro ($25/month, 7 days of daily backups) at least during registration months.

### 2. Data the privacy policy promises to delete is not deleted automatically
- Medical notes "deleted 30 days after each event": no job does this.
- ID photos "deleted 30 days after the event": deleted when an organiser decides, or when an
  account is deleted, but a photo nobody reviews stays forever.
- Accounts "3 years after your last event": no job does this.
**Fix:** one nightly clean-up job in the database (pg_cron, like the existing ones) plus a
test. Under the new law, keeping data longer than promised is a breach of the retention duty.

### 3. Children's data (law: under 18 = child, parent/guardian consent, "verifiable")
We collect guardian name, phone, email and a consent tick. "Verifiable" is not defined yet
(rules still to come), but a tick typed by the child is weak. **Fix:** email the guardian a
confirm link (or OTP) before an under-18 account can join a team; record when it was
confirmed; let the guardian withdraw. Show under-18s' names on public results only with
guardian consent (media consent text exists: check it covers results pages).

### 4. Records the new law asks for
- A simple "register of processing" (what data, why, where stored, who sees it, how long),
  kept 5 years. Can be one page in the private docs; most of it is already in the policy.
- A written breach plan: who decides, how to lock things (rotate keys, sign everyone out),
  who to tell and how fast. The regulator is still being set up, so prepare now.
- Data going abroad (Singapore): the policy says so and asks for agreement. Identity
  numbers in bulk are the sensitive case; we do not keep them. Keep it that way.

### 5. Privacy policy gaps (small)
- Does not name Cloudflare Turnstile (bot check) or the email sender service.
- If Google Analytics is ever switched on: add it to the policy and show a consent choice
  first (it sets cookies and sends data to Google).
- Organiser access: say there is an access log (see 7).

### 6. Owner-side settings to confirm (cannot be seen from the code)
In Supabase -> Authentication: email confirmation on; minimum password length 10+;
leaked-password protection (Pro feature); CAPTCHA (Turnstile) on sign-up, login and reset;
allowed redirect URLs only the site; rate limits. Supabase is retiring legacy anon and
service_role keys by end of 2026: switch to the new publishable/secret keys and disable the
old ones. Vercel: preview links protected. (2FA is already on everywhere: do not re-ask.)

### 7. Security upgrades ("strongest")
- **Organiser access log**: record every time an organiser opens a player's private details
  or an ID photo (who, when). Players can be told this exists.
- **Second organiser account** (already a question for the owner): one person holding the
  only admin login is a single point of failure.
- **Session safety**: "Log out of all devices" button; sign everyone out after a breach.
- **Abuse limits** in the database: max teams created per player per day, max join attempts,
  max ID uploads, payment transaction ID format checks and duplicate-ID detection.
- **Monitoring**: a free uptime check and an alert email when the email/deletion job fails.
- **Yearly key rotation** and a written list of where each secret lives.
- **Text that renders as HTML**: the escaping helper falls back to raw text if it fails to
  load; make the fallback escape too (CSP already blocks scripts, this is belt and braces).
- **Cloudflare copy**: `wrangler.jsonc` means a second copy may exist on Cloudflare (its
  build fails on every push). Check no old copy with old legal pages is public.

### 8. Google visibility
- Not submitted to Google Search Console yet (on hold; steps given 8 Dec).
- **Bangla is invisible to Google**: Bangla is swapped in by script on the same address,
  so Google only ever sees English. Fix: real Bangla addresses (e.g. /bn/...) with hreflang,
  generated by the build script. Big win for Bangla searches.
- Sitemap misses Fixtures and the Legal page and has old dates.
- Structured data has the organisation only; add SportsEvent for each season (dates,
  venue, organiser) and Place for venues, so Google can show event cards.
- No web app manifest / theme colour (also needed for "add to home screen").
- Google Business Profile for Obsidian Cup (owner task, free).

### 9. Venue maps
Venues are named (Shaheed Noor Hossain National Volleyball Stadium; JAFF Arena and Academy,
Bashundhara) but there is no map anywhere. **Fix:** a "Get directions" link on each venue
that opens Google Maps (or the phone's maps app). A link, not an embedded map: embedding
loads Google cookies and trackers and would need a consent choice and a CSP change. Add
the venue address to the Season 5 details and the structured data. Exact addresses to be
confirmed by the owner (never guessed).

### 10. Other things vibe-coded sites miss (checked)
- IDOR (change an ID, see someone else's data): covered by RLS + tests. Keep adding a test
  for every new table.
- Payment status written by the browser: payments are confirmed by organisers in the
  database, not by the page. Keep it so.
- Error messages: make sure database errors are never shown raw to players.
- Terms: a refund/cancellation rule for team payments if a tournament is cancelled or a
  team is removed (check payment 1.2 covers it).
- Accessibility statement page and a contact for problems (optional, good practice).

---

# Round 2 (9 Dec 2026): areas not researched before

Owner: more integrations, add-ons, security, accessibility, UX, legal; find what we have
not researched and research it. Still plain-words research, not legal advice.

## New sources
- Digital Commerce Operation Guidelines 2021 (Ministry of Commerce): Daily Star overview,
  Mahbub Law summary, refund guide (advmdshahalam.me). Cyber Security Ordinance 2025 /
  Cyber Protection Act 2026 (TRW, AIN-BD, Amnesty Nov 2026).
- bKash payment gateway (bKash tokenized checkout terms, Antom guide, developer guide).
- bKash fraud guidance (bkash.com "avoid fraud", cyber.bd first-10-minutes guide).
- WCAG 2.2 new criteria (accessiblemetrics, hemispheredm, a11y-resources, W3C).
- Cookieless analytics comparisons (Plausible, Umami, Fathom, Cloudflare, Vercel).
- Safe sport / minor athlete policies (USA Swimming MAAPP, US Rowing, Young Citizens).
- Bangladesh SMS gateways (BulkSMSBD, iSMSBD, Sunssd: about Tk 0.28-0.55 per SMS).

## Legal (new)
1. **Online payments = digital commerce rules apply (very likely).** The 2021 guidelines ask
   for: terms, refunds and conditions **in Bangla** (other languages extra); a clear
   complaint channel (phone/email) with complaints recorded and answered within **72 hours**;
   refunds paid back **through the same payment channel within about 10 days** (no forcing
   credit). Our payment policy 1.2 has a refund table but no refund deadline, no complaint
   timeline, and the legal texts exist only in English. Fix: add "refunds within 10 days to
   the same bKash number", "we answer complaints within 72 hours", and Bangla versions of
   Terms, Privacy and Payment (Claude drafts, owner checks). Possible later: DBID (Digital
   Business ID) if registration becomes a regular paid service; owner to decide, no lawyer.
2. **Cyber law (2025/2026):** online sexual harassment of women and children and
   blackmail are offences. We publish girls' and under-18 players' names and photos, and
   accept player stories. Fix: a report button / email for harmful content, a promise to
   remove reported photos fast, stories stay pre-approved (they already are: organiser
   review), and no player contact details ever public.
3. **Safeguarding policy (sport good practice for minors):** a one-page Obsidian Cup
   safeguarding and code of conduct: who to tell, no private one-to-one messaging between
   adults and under-18 players by organisers, photo rules (no changing areas, remove on
   request), parent contact for minors. Link it from Rules and the footer.
4. **Photo consent:** media consent text exists; add a simple "remove this photo" request
   path on the site and an opt-out tick for under-18s' names on public results.

## Security and anti-scam (new)
5. **Payment scams are the real-world threat.** In Bangladesh, fake pages ask for "advance
   payments" to other bKash numbers, and fake payment SMS are common. Fix: one official
   "How to pay safely" box everywhere payment appears: the ONE official bKash number (on
   hold until the owner gives it), "we never ask for your PIN or OTP", "we never message you
   first asking for money", "only pay inside your account page", and a list of official
   Instagram/Facebook/email accounts. Organisers check the transaction ID in the bKash app,
   never trust an SMS screenshot.
6. **Impersonation of organisers:** official accounts list on the About page and in the
   footer; report fakes to us.
7. GitHub (public repo): turn on secret scanning push protection and Dependabot alerts
   (free for public repos) so a key can never be pushed by mistake.

## Accessibility (manual WCAG 2.2 checks, run 9 Dec)
- Tap targets: no control smaller than 24x24 px on Home, Past seasons, Questions, Account. Pass.
- Keyboard focus never hidden under the sticky menu bar (scroll padding works). Pass.
- Visible focus ring on every focusable item tested. Pass.
- Passwords can be pasted; autocomplete set on login/sign-up fields. Pass.
- Film strip dragging has arrow buttons and arrow keys as an alternative. Pass.
- **Fail: reflow at 320 px (= 400% zoom on a laptop).** The menu bar is 5 px too wide on
  every page, pushing the menu button partly off screen; My account is 32 px too wide.
  Fix the header tools row at very narrow widths.
- Still to do by hand: a full screen-reader pass (TalkBack on Android, VoiceOver on iPhone)
  through sign-up, join team, pay, ID check, in English and Bangla; Bangla font size and
  line height for readability; text spacing override test; "consistent help" (put the same
  help/contact link in the same place on every account step).

## Integrations and add-ons (options, owner's choice)
- **WhatsApp:** "Message us on WhatsApp" button (click-to-chat link, no tracking), share
  buttons that open WhatsApp with the team join link, and a WhatsApp Channel for news.
  WhatsApp is where Bangladeshi teams already organise.
- **SMS reminders** (about Tk 0.3-0.5 each): payment due, match tomorrow, ID check result.
  Optional; email first, SMS for the important ones. Needs a provider account (owner).
- **bKash payment gateway (automatic payments):** needs a trade licence, TIN, bank account
  and approval by bKash. Removes manual transaction-ID checking and fake-SMS risk. Later,
  once Obsidian Cup has the papers; until then manual checks with the safety box above.
- **Cookieless visitor counting** instead of Google Analytics: Cloudflare Web Analytics
  (free) or Vercel Web Analytics (free tier) or Plausible/Umami: no cookies, no consent
  banner, no data sold. Owner would see visits per page and where visitors come from.
- **Uptime and error alerts:** free uptime monitor; error reporting without personal data.
- **Calendar:** "Add to calendar" (.ics file) for each season and match.
- **YouTube live** for finals (privacy-enhanced youtube-nocookie embed, load on tap).
- **Instagram:** link to posts rather than embedding the feed (embeds track visitors).
- **Install as an app** (manifest + offline player card), web push notifications later.
- **Feedback button** on every page ("Something wrong? Tell us") feeding the organiser page.

## UX (new)
- One "Help" link in the same place on every page and account step (WCAG consistent help).
- A status page for each team: paid / waiting / confirmed, with what to do next.
- Plain error messages in Bangla and English for every failed action (no raw errors).
- Empty Fixtures page between seasons: show "Season 5 coming" with follow buttons instead.
