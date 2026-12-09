// Motion mode for the public pages. Runs first, before the page is drawn.
//
//   "calm"  = short transitions only (the site as it was).
//   "showy" = the opening on each page, sections arriving as you scroll, the
//             moving background and page-to-page transitions.
//
// MOTION_DEFAULT is what every visitor gets. To look at the other mode without
// changing it for anyone else, open any page with ?motion=showy (or
// ?motion=calm) at the end of the address; the choice lasts until the tab is
// closed. Visitors who have "reduce motion" switched on always get calm.
// Logged in on this device? (a saved login with a refresh token). Marks the page at once, so the
// home page can keep room for the "Hi" strip before its script arrives: nothing jumps.
(function () {
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!/^sb-.+-auth-token$/.test(k)) continue;
      var s = JSON.parse(localStorage.getItem(k) || 'null');
      if (s && (s.refresh_token || (s.currentSession && s.currentSession.refresh_token))) { document.documentElement.classList.add('oc-signed'); break; }
    }
  } catch (e) { /* private mode */ }
})();

// Fonts are asked for straight away (before the style sheets find them), so text is drawn in its
// own font from the start and does not jump when the font arrives (speed, Dec 2026). Bangla
// readers also get the Bangla font early.
(function () {
  var fonts = ['figtree-latin-400-normal', 'figtree-latin-500-normal', 'unbounded-latin-500-normal', 'unbounded-latin-600-normal'];
  try { if (localStorage.getItem('oc_lang') === 'bn') fonts.push('noto-sans-bengali-bengali-400-normal', 'noto-sans-bengali-bengali-500-normal'); } catch (e) { /* private mode */ }
  fonts.forEach(function (f) {
    var l = document.createElement('link');
    l.rel = 'preload'; l.as = 'font'; l.type = 'font/woff2'; l.crossOrigin = 'anonymous';
    l.href = '/assets/fonts/' + f + '.woff2';
    document.head.appendChild(l);
  });
})();

(function () {
  var MOTION_DEFAULT = 'showy';   // owner said go live, 16 Nov 2026

  var root = document.documentElement, mode = null;
  var asked = /[?&]motion=(showy|calm)\b/.exec(location.search);
  try {
    if (asked) sessionStorage.setItem('oc_motion', asked[1]);
    mode = sessionStorage.getItem('oc_motion');
  } catch (e) { mode = asked && asked[1]; }
  if ((mode || MOTION_DEFAULT) !== 'showy') return;
  if (!window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;

  root.classList.add('m-on');

  // Page-to-page transition (browsers that have it; the others just load the page).
  try {
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(
      '@view-transition { navigation: auto; }' +
      '@keyframes m-vt-out { to { opacity: 0; transform: translateY(-8px); } }' +
      '@keyframes m-vt-in { from { opacity: 0; transform: translateY(12px); } }' +
      '::view-transition-old(root) { animation: 150ms cubic-bezier(0.7, 0, 0.84, 0) both m-vt-out; }' +
      '::view-transition-new(root) { animation: 300ms cubic-bezier(0.16, 1, 0.3, 1) both m-vt-in; }');
    document.adoptedStyleSheets = document.adoptedStyleSheets.concat(sheet);
  } catch (e) { /* older browser: no page transition */ }

  // Safety net: if the motion script never arrives, show the page as normal.
  setTimeout(function () { if (!root.classList.contains('m-ready')) root.classList.remove('m-on'); }, 3000);
})();
