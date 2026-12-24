---
paths:
  - "supabase/**"
  - "js/oc-accounts.js"
  - "js/account*.js"
  - "js/admin*.js"
  - "scripts/email/**"
---

# Database and player data

- Every table has Row Level Security on, with a policy per action limited to the row's owner
  or to organisers with the two-step login. Test it while logged out too.
- New database change = a new numbered file in `supabase/migrations/`. Never edit a migration
  she has already run. Add checks to `supabase/tests/rls_test.mjs` and run it.
- The secret (service_role) key never goes in page code, the repo or chat. Pages use only the
  publishable key.
- Anyone under 18 is a child under Bangladesh's Personal Data Protection Act 2026: their data
  needs a parent or guardian's consent. The site does not fully do this yet (13 to 17 year olds
  can sign up alone); the fix waits for the owner's decision, see `docs/HANDOVER.md`.
- ID numbers are sensitive: keep deleting the number after the ID check.
- Collect only what a feature needs. Ask her before adding a new kind of personal data.
- Logged-out visitors may run only the three functions of the parent's page (032). `rls_test.mjs` fails on any other.
