// Bold extras for the public pages (owner, 1 Dec 2026): moving partner logos, the
// crossing word ribbon on the home page, the big footer wordmark, the season rail
// on the season pages and the photo wall on Player stories.
// Everything still reads fine without this script; motion only in showy mode and
// never under "reduce motion".
(function () {
  var root = document.documentElement;
  function moving() { return root.classList.contains('m-on') && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // Partner logos: one endless strip instead of a grid.
  function partners() {
    if (!moving()) return;
    // phones and tablets: a tap counts as hover and froze the strip, and the logos stayed grey;
    // there the row is swiped by hand instead (css/flair.css), in full colour (owner, 3 Dec 2026)
    if (window.matchMedia && matchMedia('(hover: none)').matches) return;
    document.querySelectorAll('ul.g-partners').forEach(function (ul) {
      if (ul.closest('.fl-marquee')) return;
      var box = document.createElement('div'); box.className = 'fl-marquee';
      var track = document.createElement('div'); track.className = 'fl-track';
      ul.parentNode.insertBefore(box, ul); box.appendChild(track); track.appendChild(ul);
      var copy = ul.cloneNode(true); copy.setAttribute('aria-hidden', 'true');
      copy.querySelectorAll('a, button').forEach(function (a) { a.tabIndex = -1; });
      track.appendChild(copy);
      track.style.setProperty('--fl-dur', Math.max(24, ul.children.length * 6) + 's');
    });
  }

  // Word ribbon: two tapes crossing, sliding as the page scrolls.
  function ribbon() {
    var rib = document.querySelector('.fl-ribbon'); if (!rib) return;
    rib.querySelectorAll('.fl-ribbon-row').forEach(function (r, i) { r.innerHTML += r.innerHTML; if (r.parentNode === rib) { var band = document.createElement('div'); band.className = 'fl-band fl-band-' + (i + 1); rib.insertBefore(band, r); band.appendChild(r); } });
    // Anchor: the second copy's first word (Volleyball / U19 volleyball) sits at 15% of the screen
    // in the middle of the scroll, so both sports are always in view.
    function anchor() {
      rib.querySelectorAll('.fl-ribbon-row').forEach(function (r, i) {
        var spans = r.querySelectorAll('span'), per = spans.length / 4;     // the words appear four times
        var s = spans[Math.round(per)] || spans[0];
        r.style.setProperty('--fl-o', (0.25 * rib.clientWidth - s.offsetLeft) + 'px');
      });
    }
    anchor();
    window.addEventListener('resize', anchor);
    var again = null;   // the words change when the language changes: measure again
    new MutationObserver(function () { clearTimeout(again); again = setTimeout(anchor, 60); }).observe(rib, { subtree: true, childList: true, characterData: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(anchor);
    if (!moving()) return;
    var tick = false;
    function draw() {
      tick = false;
      var b = rib.getBoundingClientRect(), vh = window.innerHeight;
      if (b.bottom < -200 || b.top > vh + 200) return;
      var p = (vh - b.top) / (vh + b.height);          // 0 when it appears, 1 when it leaves
      rib.style.setProperty('--fl-p', Math.max(-0.2, Math.min(1.2, p)).toFixed(4));
    }
    window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(draw); } }, { passive: true });
    window.addEventListener('resize', draw); draw();
  }

  // Footer: the name huge across the bottom; it fills with light when it comes into view.
  function footerWord() {
    var foot = document.querySelector('.g-footer'); if (!foot || foot.querySelector('.fl-word')) return;
    var w = document.createElement('p'); w.className = 'fl-word'; w.setAttribute('aria-hidden', 'true'); w.textContent = 'Obsidian Cup';
    var tag = document.createElement('p'); tag.className = 'fl-foot-tag'; tag.dataset.key = 'heroTagline'; tag.textContent = 'Carved by Legacy · Crowned in Obsidian';
    foot.appendChild(tag);
    foot.appendChild(w);
    function fit() { w.style.fontSize = ''; var s = foot.clientWidth / w.scrollWidth; w.style.fontSize = (parseFloat(getComputedStyle(w).fontSize) * s * 0.98) + 'px'; }
    fit(); window.addEventListener('resize', fit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    if (!('IntersectionObserver' in window) || !moving()) { w.classList.add('is-in'); return; }
    new IntersectionObserver(function (es, io) { es.forEach(function (e) { if (e.isIntersecting) { w.classList.add('is-in'); io.disconnect(); } }); }, { threshold: 0.4 }).observe(w);
  }

  // Season pages: a rail of season numbers that follows you and shows where you are.
  function seasonRail() {
    var events = [].slice.call(document.querySelectorAll('article.g-event[id]'));
    if (events.length < 3) return;
    var nav = document.createElement('nav'); nav.className = 'fl-rail'; nav.setAttribute('aria-label', 'Seasons');
    nav.innerHTML = '<ol>' + events.map(function (ev) {
      var h = ev.querySelector('h2'), name = h ? h.textContent.trim() : ev.id;
      var n = (name.match(/\d+/) || [''])[0], fs = /futsal/i.test(name);
      return '<li><a href="#' + ev.id + '" title="' + name.replace(/"/g, '&quot;') + '"><b>' + n + '</b><span>' + (fs ? 'FS' : 'VB') + '</span><i class="fl-sr">' + name + '</i></a></li>';
    }).join('') + '</ol>';
    document.body.appendChild(nav);
    var links = nav.querySelectorAll('a');
    var first = events[0], last = events[events.length - 1];
    function show() {
      var vh = window.innerHeight, on = first.getBoundingClientRect().top < vh * 0.6 && last.getBoundingClientRect().bottom > vh * 0.4;
      nav.classList.toggle('is-on', on);
      var cur = 0; events.forEach(function (ev, i) { if (ev.getBoundingClientRect().top < vh * 0.45) cur = i; });
      links.forEach(function (a, i) { a.classList.toggle('is-here', i === cur); if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    }
    var tick = false;
    window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(function () { tick = false; show(); }); } }, { passive: true });
    window.addEventListener('resize', show); show();
  }

  // Photo walls outside the home page: double each column so it can loop.
  function walls() {
    document.querySelectorAll('.br-wall[data-fl-wall] .br-wall-track').forEach(function (t) { t.innerHTML += t.innerHTML; });
  }


  // Menu bar: one Ice line that glides to the link you point at, and rests under this page.
  function navInk() {
    var nav = document.querySelector('.g-header .g-nav'); if (!nav || nav.querySelector('.fl-ink')) return;
    var ink = document.createElement('span'); ink.className = 'fl-ink'; ink.setAttribute('aria-hidden', 'true');
    nav.appendChild(ink); nav.classList.add('fl-has-ink');
    function to(a) {
      if (!a || !a.offsetWidth) { ink.style.opacity = '0'; return; }
      var n = nav.getBoundingClientRect(), r = a.getBoundingClientRect();
      ink.style.opacity = '1';
      ink.style.transform = 'translateX(' + (r.left - n.left) + 'px) scaleX(' + r.width + ')';
    }
    function rest() { to(nav.querySelector('a[aria-current="page"]')); }
    nav.querySelectorAll('a').forEach(function (a) { a.addEventListener('mouseenter', function () { to(a); }); a.addEventListener('focus', function () { to(a); }); });
    nav.addEventListener('mouseleave', rest); nav.addEventListener('focusout', rest);
    rest();
    // measure again whenever a link changes size (late fonts, new language) and after load:
    // some browsers report the fonts ready before they have swapped in
    if ('ResizeObserver' in window) { var ro = new ResizeObserver(rest); ro.observe(nav); nav.querySelectorAll('a').forEach(function (a) { ro.observe(a); }); }
    if (document.fonts) { if (document.fonts.ready) document.fonts.ready.then(rest); if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', rest); }
    window.addEventListener('load', rest);
    window.addEventListener('pageshow', rest);
    requestAnimationFrame(function () { requestAnimationFrame(function () { ink.classList.add('fl-glide'); }); });
  }

  // Phone menu: the tagline (English only, owner) and both Instagram pages at the bottom.
  function menuFoot() {
    var menu = document.querySelector('.g-menu'); if (!menu || menu.querySelector('.fl-menu-foot')) return;
    var c = (typeof SITE_CONFIG !== 'undefined' && SITE_CONFIG) || {};
    var foot = document.createElement('div'); foot.className = 'fl-menu-foot';
    foot.innerHTML = '<p>Carved by Legacy · Crowned in Obsidian</p>' +
      '<a href="' + (c.instagramVolleyballUrl || 'https://www.instagram.com/obsidian.volleyball/') + '" target="_blank" rel="noopener">@obsidian.volleyball ↗</a>' +
      '<a href="' + (c.instagramFutsalUrl || 'https://www.instagram.com/obsidian.futsal/') + '" target="_blank" rel="noopener">@obsidian.futsal ↗</a>';
    menu.appendChild(foot);
  }

  // Top of each page: the photo sinks and the heading lifts a little as you scroll away.
  function depth() {
    if (!moving()) return;
    var head = document.querySelector('.br-pagehead, .g-hero2'); if (!head) return;
    var tick = false;
    function draw() {
      tick = false;
      var b = head.getBoundingClientRect();
      if (b.bottom < 0) return;
      head.style.setProperty('--fl-s', Math.max(0, Math.min(1, -b.top / b.height)).toFixed(4));
    }
    window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(draw); } }, { passive: true });
    draw();
  }

  // Copies of words must exist before the language is applied, so switching
  // English <-> Bangla changes them too (this script sits at the end of the page).
  partners(); ribbon(); seasonRail(); walls();
  document.addEventListener('DOMContentLoaded', function () { footerWord(); navInk(); menuFoot(); depth(); });
})();
