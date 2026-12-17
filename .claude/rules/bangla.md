---
paths:
  - "docs/translation/**"
  - "js/lang.js"
  - "js/lang-site.js"
  - "js/oc-accounts.js"
  - "scripts/build_bn.py"
  - "scripts/email/**"
---

# Bangla text

Before writing or changing any Bangla, read `docs/translation/BANGLA-VOICE.md` and follow it.

- Claude drafts Bangla; the owner checks it. List every new or changed Bangla line in
  `docs/HANDOVER.md` under "Bangla for her to read".
- Every new English line gets its Bangla in the same change, not an empty entry.
- Edit `docs/translation/site-text.json`, then run `python3 scripts/build_bn.py`. Never edit
  `js/lang-site.js` by hand.
- Check a page for English left in Bangla mode: `node scripts/site-tests/bn-gaps.js /page`
  (site served on localhost:8765).
