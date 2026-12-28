# Moving the website to another address or host

Checked and rehearsed 28 Dec 2026. No domain is chosen yet; nothing here has been done for real.
Players' accounts, photos, consents and emails live in Supabase and GitHub, so a move never
touches them. The old address keeps working during the whole move.

## What players notice

- They log in once more on the new address (a browser keeps a log-in per address).
- Old links (Instagram posts, team links, emails) keep working, and after step 8 they land on
  the same page at the new address.

## The host: why not stay on the free Vercel plan

- Vercel's free (Hobby) plan is only for "personal or non-commercial use", and Vercel may switch
  a free site off without notice (Terms, section 4, version of 19 Oct 2026).
- Vercel staff told a volunteer-run student conference that ticket sales are not allowed on it,
  even when the site only links to them (community.vercel.com, topic 1840). Entry fees by bKash
  are close to that. They told a free-to-enter chess cup it should be fine (topic 39083).
- So: be off the free plan before teams pay. Two ways: the Cloudflare copy (free for a site of
  plain files) or Vercel Pro (20 US dollars a month per person who works on it, before tax).
- Cloudflare calls its free plan "for personal or hobby projects that aren't business-critical".
  No ban on commercial use was found on its plans page, but read its terms again before moving.

## What is already prepared

| Thing | Where |
| --- | --- |
| The address, and earlier addresses | `site.json`, changed only by `scripts/move_site.py` |
| Guard on every push, with a rehearsal of a move | `.github/workflows/address-check.yml` |
| Redirects and security settings | `vercel.json` (the original); copies for Cloudflare and Netlify (`_headers`, `_redirects`) and Apache hosts such as Hostinger (`.htaccess`), made by `scripts/build_host_files.py` |
| Working spare copy on Cloudflare | obsidian-cup.obsidiancup-official.workers.dev, updated on every push to `main` |
| Log-in links, team links, player card | use the address the visitor is on |

The Cloudflare check on GitHub looks red on every push. Each commit is built twice: the first
build works and updates the copy, a second one fails. It appears to be the preview build of the
`redesign` branch, so it does not matter for moving.

## The move, in order

Owner steps are given to her one at a time, with the exact clicks. Claude steps are marked.

1. **Buy the domain** (owner). On Cloudflare it can be joined to the spare copy directly; a domain
   bought elsewhere must first use Cloudflare's name servers.
2. **Join it to the host** (owner). Cloudflare: Workers & Pages → obsidian-cup → Settings →
   Domains & Routes → Add → Custom domain. Vercel: project → Settings → Domains → Add.
   Another host: publish the top folder of the repo from GitHub, branch `main`, no build command.
   Wait until the new address opens with a padlock. Claude checks every page, the old short
   addresses, the 404 page and the security settings on it.
3. **Let log-in accept the new address as well as the old one:**
   - Claude: `python3 scripts/move_site.py https://NEW --prepare`, push.
   - Supabase → Edge Functions → `login-with-code` → paste the file → Deploy.
   - Supabase → Authentication → URL Configuration → Redirect URLs: add
     `https://NEW/pages/account.html`. Keep the old one.
   - Google Cloud Console → Credentials → the OAuth client → Authorised JavaScript origins:
     add the new address. (The redirect address is Supabase's and stays.)
   - Cloudflare Turnstile → the widget → add the new hostname. Keep the old one.
4. **Change the address in the repo** (Claude): `--dry-run` first, then
   `python3 scripts/move_site.py https://NEW`, push. Pages, sitemap, share pictures, emails and
   the daily site check follow; the Rules PDF is built again by itself.
5. **Supabase, the last two** (owner): Authentication → URL Configuration → Site URL = the new
   address; Authentication → Email Templates → paste the five files from
   `supabase/email-templates/`.
6. **Test together:** sign up and confirm the email, log in with email, Google and player code,
   reset a password, open a team link, open the organiser page.
7. **Legal texts:** the Terms name the old address and the Privacy Notice names Vercel as the
   host. Publish new versions (never edit the old ones); players agree again at log-in.
   Then change the links in both Instagram profiles, Facebook and Google Search Console.
8. **After a few weeks** (Claude): `python3 scripts/move_site.py --redirect-old`, push. The old
   Vercel address then sends every page to the new one. The old Vercel project must stay, on
   the free plan, only for this.

Best time: before registration opens, never while teams are paying.

## If something goes wrong

Before step 8 the old address still shows the whole site: run `move_site.py` with the old address,
push, and set the Site URL in Supabase back. No player data was moved, so nothing is lost.
