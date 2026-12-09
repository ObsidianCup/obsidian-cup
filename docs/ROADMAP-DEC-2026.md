# Week-by-week roadmap (made 9 Dec 2026)

Owner, 9 Dec: text messages later (use email for now); automatic bKash payments on hold;
everything else in the design pass and legal/security check is approved for the plan.
Budget: about 40% of her Claude limit on Obsidian work, so ONE batch per week, done in one
sitting where possible, tested, shown with screenshots, then live on her "live".
If Season 5 dates arrive early, move weeks 2-3 (safety, legal, payments box) before
registration opens.

Sources: `docs/DESIGN-PASS-DEC-2026.md`, `docs/LEGAL-SECURITY-AUDIT-DEC-2026.md`,
`docs/PERFECTION-PLAN.md`.

## Areas we had looked at less (found 9 Dec)
- **Free database limits:** 500 MB database, 1 GB file storage, project pauses after a week
  with no activity, no backups (Supabase pricing page, Dec 2026). The 15-minute email job
  keeps it awake. ID photos (up to 1.5 MB) and profile photos fill storage in a busy season
  unless deleted on time: add a storage usage check to the organiser page and alert at 70%.
- **Automatic test gate on GitHub:** the site tests run only when Claude runs them. A GitHub
  Action could run the page checks on every push to main, so a broken page never goes live
  unnoticed.
- **Broken links and images:** no regular check. Add to the test gate.
- **Match day on phones:** organisers check players with the player card; no QR scan yet.
  A QR code on the card that opens a check page for organisers (no data in the code itself).
- **Run book for a second organiser:** how to approve teams, check payments, handle a
  complaint, what to do if the site breaks. Written in plain words.
- **Email deliverability:** emails go from a Gmail address. With the domain (owner task):
  a branded address and SPF/DKIM/DMARC so emails do not land in spam.
- **Sponsor value:** a short partners page section with numbers (players, teams, seasons,
  visitors once counted) to help win sponsors.
- **Bangla numbers and dates:** show dates and numbers in Bangla digits on the Bangla site.
- **Photo credits and rights:** who took each photo; permission noted.

## Week 1 (14-20 Dec): agreed first three — BUILT 9 Dec, waiting for her "live" (see HANDOVER)
- Profile photo in the menu bar; "Hi, <name>" strip on Home with team and next step.
- Bangla "Open my account" bug and English button label for screen readers.
- Speed: Bangla text loaded only when chosen, photos load when scrolled to, smaller images,
  lighter line drawings, Questions page jump fixed.
- Menu bar too wide at 400% zoom (320 px).
- **To do (owner, 9 Dec, before week 1 goes live):** the "Hi, <name>" box on Home should be a
  notification at the side, not a box sitting in the opening screen. Same content (photo, team,
  next step, Open my account). Build it, show screenshots, and only then ask for "live".

## Week 2 (21-27 Dec): keep player data safe
- Weekly encrypted database backup (or Supabase Pro decision) and a restore test.
- Nightly clean-up job: medical notes, unchecked ID photos, 3-year inactive accounts.
- Storage usage check + alert. GitHub secret scanning push protection + Dependabot.
- Guardian confirms by email before an under-18 can join a team.
- Organiser access log; "log out of all devices"; abuse limits (teams, joins, uploads).

## Week 3 (28 Dec-3 Jan): legal texts and trust
- Privacy: say what the browser keeps on the player's device (`oc_me` name/team/photo copy, `oc_lang`).
- Payment policy: refunds within 10 days to the same number; complaints answered in 72 hours.
- Privacy additions (Turnstile, email service); register of processing; breach plan.
- Safeguarding and code of conduct page; "report a problem" and "remove my photo" requests.
- "How to pay safely" box and official accounts list (bKash number slot left empty until
  the owner gives it).
- Bangla versions of Terms, Privacy and Payment (Claude drafts, owner checks).

## Week 4 (4-10 Jan): Google, maps, counting visitors
- Bangla pages Google can find (own addresses + hreflang), sitemap fixed, event and venue
  structured data, app install (manifest, icon, theme colour).
- "Get directions" links for venues (owner confirms addresses).
- Cookieless visitor counting; uptime alert; automatic test gate and broken-link check.
- Google Search Console when the owner un-holds it.

## Week 5 (11-17 Jan): design pass
- Winners stand out (sample made), one main heading per page, season timeline, Past
  seasons jump buttons and folding seasons, close empty gaps, shorter phone Next up panel.
- Gentle motion: headings settle, champion shine, page transitions with the logo staying put.

## Week 6 (18-24 Jan): features
- My account tabs and phone bottom bar; monotone badges; holographic card smoother.
- Team status (paid / waiting / confirmed + next step); Help link in the same place
  everywhere; feedback button; WhatsApp message and share buttons; Add to calendar;
  Fixtures page useful between seasons; Hall of fame.

## Week 7 (25-31 Jan): extra mile and final check
- One wow moment (owner picks): 3D trophy, match-day live board, or winners' accent colour.
- Share cards for champions and MVPs; QR check on player card; organiser run book.
- Full screen-reader pass (TalkBack, VoiceOver) in English and Bangla; final audit; live.

**Expected ready: Sunday 31 January 2027**, if one batch a week fits the budget. Things
that wait on the owner (bKash number, Season 5 details, venue addresses, domain, second
organiser, Google) slot in when she sends them and do not move the date.
Later (not dated): SMS reminders, automatic bKash payments.
