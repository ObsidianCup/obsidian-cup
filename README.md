# Obsidian Cup — Official Website

**Live site:** [obsidiancup.vercel.app](https://obsidiancup.vercel.app)

Volleyball and futsal tournaments in Dhaka, Bangladesh. Player accounts, team registration and results.

---

## Tech stack

| Layer | Technology |
|---|---|
| Pages | Static HTML, CSS custom properties, vanilla JavaScript (no framework, no build step) |
| Fonts | Unbounded, Figtree, Noto Sans Bengali, self-hosted in `assets/fonts` |
| Accounts, teams, payments | Supabase (database with Row Level Security, Edge Function `login-with-code`) |
| Emails | GitHub Action `send-emails.yml` (Gmail SMTP) |
| Hosting | Vercel (live); a Cloudflare Worker copy is ready (`wrangler.jsonc`) |
| Analytics | Google Analytics, only after the visitor presses Allow; never for logged-in players or on account pages |

Design rules: `.ux-profile.md`. Rules for Claude: `CLAUDE.md` and `.claude/rules/`.
Where things stand: `docs/HANDOVER.md`.

---

## Project structure

```
obsidian-cup/
├── index.html, 404.html     # Home and error page
├── pages/                   # All other pages
├── css/                     # glass.css (base), brand.css (public pages), account*.css, motion.css
├── js/
│   ├── config.js            # Season switches (no-code edits)
│   ├── components.js        # Menu bar and footer
│   ├── lang.js, lang-site.js# English / Bangla (lang-site.js is built, do not edit)
│   └── page-*.js            # One script per page (no inline scripts)
├── assets/                  # Photos, line art, logos, fonts
├── supabase/                # Database migrations, tests, Edge Function
├── scripts/                 # Build helpers and site tests
├── docs/                    # Plans, handover, history, legal and translation sources
├── site.json                # The site address (change with scripts/move_site.py)
└── vercel.json              # Redirects and security headers
```

Images are kept small for mobile data: logos at most ~420px wide, phone copies of photos in
`assets/photos/xs/`.

---

## Season Management

Season toggles live in `js/config.js`:

```js
tournamentActive: false,   // shows Fixtures in nav
registrationOpen: false,   // shows Register in nav; when false, the register page shows a "closed" message
rulesVisible: false,       // shows Rules in nav
```

When opening registration for a new season:
1. Set `registrationOpen: true` in `js/config.js`.
2. Update the event details, fee, dates and form links in `pages/register.html`.
3. Remove the `<meta name="robots" content="noindex" />` line at the top of `pages/register.html` so Google can list it.

---

## Built by

Uriana — founder of Obsidian Cup, Dhaka, Bangladesh. 2026.
