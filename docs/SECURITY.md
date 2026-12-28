# Security: what is in place and what is left to do

Written 13 Nov 2026 after a full security pass. Plain words on purpose.

## What was checked

- Every page script, for ways a visitor's text could run as code.
- The security headers the site sends (`vercel.json`).
- Every database table, rule and function (`supabase/migrations`).
- The log-in-with-code function, the email sender and its GitHub workflow.
- The three libraries in `js/vendor` against the official published files.
- The repository, for secrets or player data (none found).

## What was already good

- Every table has row level security; players see only their own data.
- Organiser rights need the two-step login, checked in the database.
- No inline scripts; the secret key is only in GitHub and Supabase.
- Log-in tries are counted and limited; the anti-bot check is on.

## What changed on 13 Nov

| Area | Change |
| --- | --- |
| Email sender | The email library (nodemailer 6.9.16) had known security holes, including one that could send an email to the wrong domain. Updated to 10.5.0. The sender now refuses anything that is not one plain email address. |
| Database (014) | A handful of helper functions could be run by visitors who are not logged in (harmless ones, but none should be open). Now none can. Published events can be read by visitors without an error. |
| Database (014) | Throwaway email addresses cannot make an account. |
| Log in with code | Only the live site may call it; wrong answers all take the same time, so nobody can find out which codes exist; odd or oversized requests are refused early. |
| Headers | Inline style blocks and inline event handlers are now blocked too; more browser features switched off; account and organiser pages are marked "do not index" in the headers as well. |
| Legal page | Documents are cleaned before they are shown: plain formatting only. |
| Organiser CSV | Cells that a spreadsheet could read as a formula are made safe even behind spaces or a tab. |
| GitHub | Workflow actions pinned to exact versions; the email job never runs in a copy of the repository; Dependabot proposes updates. |
| Reporting | `/.well-known/security.txt` tells researchers where to write. Its date must be renewed before 1 Nov 2027. |

## Cookies and visitor privacy (13 Nov, late)

- The public site sets **no cookies** and contacts **no other company** when
  a page opens. Checked in a test browser: zero cookies, zero outside requests.
- Google Analytics is switched off (`analyticsEnabled: false` in
  `js/config.js`). It had been running with cookies and without telling
  visitors, and the Privacy notice did not mention it. With it off there is
  nothing to ask permission for, so no cookie banner is needed.
- Since 29 Dec 2026 the cookie choice is built (`js/analytics.js`): nothing from Google until the visitor
  presses Allow, never for logged-in players, never on account, organiser or legal pages. Google's addresses are in the
  general security policy again; the account and organiser pages have their own policy without them.
  It is switched on only together with Privacy Notice 1.6 (steps in `docs/HANDOVER.md`).
- Fonts are served from the site itself (`assets/fonts`), no longer from
  Google. Google is gone from the security policy for styles and fonts.
- What the browser remembers on the visitor's own device, never sent anywhere:
  the language choice, and for logged-in players the login itself and whether
  the checklist was closed. The anti-bot check (Cloudflare Turnstile) loads
  only on the account page.

## To do, by the owner (one at a time, in this order)

1. (Done 13 Nov.) **Run migration 014.** Supabase → SQL Editor → New query → paste all of
   <https://raw.githubusercontent.com/ObsidianCup/obsidian-cup/main/supabase/migrations/014_security_hardening.sql>
   → Run. Then a new query: `notify pgrst, 'reload schema';` → Run.
2. (Done 13 Nov.) **Redeploy the log-in function.** Supabase → Edge Functions →
   `login-with-code` → Code → replace everything with
   <https://raw.githubusercontent.com/ObsidianCup/obsidian-cup/main/supabase/functions/login-with-code/index.ts>
   → Deploy. "Verify JWT" stays off.
3. ~~Delete the unknown account~~ Done 14 Nov.
4. ~~Two-step login on every account that can change the site.~~ Already on
   everywhere (owner, 14 Nov: GitHub, Supabase and her other accounts). Do
   not ask her to set it up again.
5. ~~GitHub Advanced Security~~ Done 14 Nov: secret scanning and push
   protection on, private vulnerability reporting, dependency graph,
   Dependabot alerts and security updates, CodeQL default setup. AI Scan and
   agentic autofix left off on purpose (they use paid credits). A Claude
   session cannot read the code scanning or Dependabot alert lists; she has
   to look at the "Security and quality" tab and send a screenshot.
6. ~~Ruleset for `main`~~ Done 14 Nov: "Protect main", active, blocks
   deletion and force pushes only (checked through the GitHub API).
7. ~~URL Configuration~~ Checked 14 Nov: Site URL is the live address and the
   only redirect address is the live account page. (A new host's address
   must be added here when the site moves.)
8. ~~Sign In / Providers~~ Checked 14 Nov: only Email and Google enabled;
   confirm email on; manual linking and anonymous sign-ins off; minimum
   password 8; "Require current password when updating" must stay off (the
   site changes passwords through the forgot-password link); magic links are
   not used by the site. Forgot-password works live. The owner chose to keep
   "Allow new users to sign up" on before launch.
9. ~~Attack Protection~~ Confirmed on (Turnstile), 14 Nov. Rate limits
   raised 28 Dec for shared phone addresses (values in `docs/HANDOVER.md`).

The list is finished.

## If something goes wrong

Step by step for a data leak, a lost phone, a fake payment or a worry about a child: `docs/IF-SOMETHING-GOES-WRONG.md`.

- A real player's email is refused: Supabase → Table Editor →
  `blocked_email_domains` → delete the row for that domain.
- A key was pasted somewhere public: make a new one in the same place the old
  one came from (Supabase → Project Settings → API Keys, or Google → App
  passwords), put the new one in GitHub → Settings → Secrets, delete the old.
  A removed commit does not un-leak a key.
- Someone reports a hole: thank them, do not share details publicly, and open
  a new Claude chat with the handover file.

## Not possible to check from a Claude session

The live Supabase settings above, real emails, Google log in, the anti-bot
check, and how the headers arrive from the live host. After the next push,
<https://securityheaders.com> and <https://observatory.mozilla.org> show the
live headers (both free, no account).

## Checks to re-run after changes

`supabase/tests/rls_test.mjs` (includes: no function open to visitors, every
table has row level security, visitors can write nothing),
`scripts/email/sender_test.mjs`, `python3 scripts/check_vendor.py`,
`python3 scripts/build_host_files.py --check`, and the site tests.
