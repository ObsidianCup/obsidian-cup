# Site tests

Browser tests that run against a local copy of the site. They never touch the
real database: `fake-supabase.js` stands in for it.

**All of them run by themselves** after every push to `main` and every Monday (`.github/workflows/tests.yml`, in six groups side by side);
a test that fails twice sends one email to the organisers' Gmail. By hand, with its own web server:

```
npm ci --prefix scripts/site-tests && npm ci --prefix scripts/email
node scripts/site-tests/run-all.js /tmp/oc-shots            # everything, or one group: rules, pages, phones, account, quality, scoring
```

A new test file must be added to `GROUPS` in `run-all.js`, print `FAIL` or end with an error when something is wrong, and never reach the
real database. One at a time, as before:

```
python3 -m http.server 8765            # in the repo folder, leave running
mkdir -p /tmp/oc-shots/shots2
node scripts/site-tests/full-audit.js /tmp/oc-shots       # every page, EN and BN, 4 widths, every link
node scripts/site-tests/account-flows.js /tmp/oc-shots    # log in, sign up, reset, agreement, sports, profile
node scripts/site-tests/more-checks.js /tmp/oc-shots      # accounts switched on, reduced motion, keyboard, menu
node scripts/site-tests/admin-checks.js /tmp/oc-shots     # organiser page: ID checks, new photos, played-before claims (019)
```

They need Playwright (`npm i -g playwright`, or set `NODE_PATH` to where it is).
`full-audit.js` prints nothing but the link count when all is well. The two
"broken [null]" lines for account and admin are hidden photo placeholders.

Other tests: `supabase/tests/rls_test.mjs` (database rules),
`scripts/email/sender_test.mjs` (emails and scheduled account deletion),
`python3 scripts/build_host_files.py --check` (host files match vercel.json).

`stories-checks.js`: the Player stories form saves to the database (falls back to email), organisers see and remove stories.
`tilt-checks.js`: the holographic player card tilts smoothly, eases back, ID card too, nothing under reduced motion.

`motion-checks.js`: the "showy" motion mode (`?motion=showy`) on every public
page in both languages at 375 and 1280: nothing stays hidden, no sideways
scroll, calm mode untouched, off under reduced motion, falls back if the
script is missing. Run it like the others, with the site on localhost:8765.

`parent-checks.js`: under-18 players (032), end to end: the tick and parent's email in the ID form, what the
organiser sees, a parent's no, the email text. Runs the real migrations in an in-memory Postgres
(`PGLITE=<folder with @electric-sql/pglite>`).

`login-error-checks.js`: a wrong password or unfinished sign-up shows its message on screen, right above the button.

`quality-checks.js`: accessibility (axe-core, `AXE=/path/to/axe.min.js`), jumping
layout and page weight on every page, and the registration switch
(`registrationOpen` in `js/config.js`) off and on.

`cookie-checks.js <folder>`: the cookie question and Google Analytics, with the switch on and a stand-in for Google:
nothing before Allow, No removes the cookies, never when logged in or on account and legal pages.

`swipe-checks.js`: on a phone the partner logos move by themselves, follow a finger and carry on.

`phone-checks.js <folder>`: phone users come first. Every page and account step at 320, 360 and 412px, with
larger phone text, English and Bangla: script errors, sideways scroll, words cut off or outside their card,
buttons too small for a thumb, form boxes that make an iPhone zoom in, the name under the Log in button.
Second argument: only the steps whose name matches, e.g. `'team|my-'`. Must end with 0 findings.

`bad-day-checks.js <folder> [filter]`: what could go wrong for real visitors: no internet, a database that does not
answer, a missing script, Instagram's browser, blocked storage, an iPhone's ID photo, very long names, switching
language halfway, the Back button, expired links, an old browser. Must end with 0 failed.

`ease-checks.js`: what scanners do not see: box borders strong enough to notice, hints and errors read with their
box, new steps and tabs announced, nothing hidden behind the bottom tab bar, Bangla headings with room, Find a rule.

`hub-checks.js`: the team dashboard as captain, vice captain, player, waiting player, paid, match week and after; saves pictures (`hub-*.png`).

`score-engine-test.js` (300 matches on two phones with late messages, no browser) and `score-checks.js <folder> [pages-en|pages-bn|duo|captains]`:
courtside scoring with the real database rules in memory (`PGLITE=<folder with @electric-sql/pglite>`). The parts can run side by side.
