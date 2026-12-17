---
paths:
  - "css/**"
  - "index.html"
  - "404.html"
  - "pages/**"
  - "js/components.js"
  - "js/motion*.js"
  - "js/page-*.js"
  - "js/account*.js"
  - "assets/**"
---

# Design and UI

- Read `.ux-profile.md` before changing layout, CSS, motion or wording. It wins over any
  general design advice.
- Small fixes go live without a sample; new looks need a sample and her yes first (see CLAUDE.md).
- New page: name the page pattern (`page-patterns` skill) before writing markup.
- Every layout works at 375px and 1280px with no sideways scroll.
- Keep pages light for phones on mobile data: compress new images, give phone-size copies
  (`assets/photos/xs/`), logos under ~420px wide. A replaced photo gets a new file name
  (photos are cached for 7 days).
- No inline `<script>` or `<style>` and no inline event handlers (the security headers block them).
- Never show a player under 18 with full name, photo and school together on a public page.
