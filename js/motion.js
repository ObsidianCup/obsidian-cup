// "Showy" motion for the public pages. Does nothing unless js/motion-boot.js
// switched it on (class m-on on <html>). Styles: css/motion.css.
(function () {
  var root = document.documentElement;
  if (!root.classList.contains('m-on')) return;

  var REVEAL_MS = 600, STEP_MS = 60, MAX_STEPS = 7;
  // Weak phones and data-saving visitors keep the arriving sections but not
  // the background that follows the scroll.
  var conn = navigator.connection || {};
  var lite = !!conn.saveData || (navigator.deviceMemory && navigator.deviceMemory <= 2) || window.innerWidth < 700;

  function start() {
    try {
      facets();
      reveals();
      arc();
      sketches();
      scoreboard();
      root.classList.add('m-ready');
    } catch (e) {
      root.classList.remove('m-on');      // anything unexpected: plain page
    }
  }

  // ---------- Sections arrive as they scroll into view ----------
  var LISTS = 'ul, ol, .g-champs, .g-steps';
  var OPEN = 'section, article, .g-wrap, .g-about-body, .g-band-inner';
  var SKIP = '.g-pagehead, .g-hero2, .m-arc, .fl-ribbon, script, style, template';

  function collect(el, depth, out) {
    Array.prototype.forEach.call(el.children, function (c) {
      if (c.hidden || c.matches(SKIP)) return;
      var n = c.children.length;
      if (c.matches(LISTS) && n >= 2 && n <= 16) out.push({ el: c, items: Array.prototype.slice.call(c.children) });
      else if (depth < 4 && n >= 1 && c.matches(OPEN)) collect(c, depth + 1, out);
      else out.push({ el: c });
    });
  }

  function reveals() {
    var main = document.querySelector('main');
    if (!main) return;
    var units = [];
    collect(main, 0, units);
    var fold = window.innerHeight * 0.92, waiting = [];

    units.forEach(function (u) {
      if (u.el.getBoundingClientRect().top < fold) return;        // already on screen: leave it alone
      (u.items || [u.el]).forEach(function (el, i) {
        el.setAttribute('data-m', '');
        if (u.items) el.style.setProperty('--i', Math.min(i, MAX_STEPS));
      });
      waiting.push(u);
    });
    if (!waiting.length) return;

    function show(u) {
      if (u.done) return;
      u.done = true;
      var els = u.items || [u.el];
      els.forEach(function (el) { el.classList.add('m-in'); });
      // afterwards the element is exactly as it was before (its own hover styles work again)
      setTimeout(function () {
        els.forEach(function (el) { el.removeAttribute('data-m'); el.classList.remove('m-in'); el.style.removeProperty('--i'); });
      }, REVEAL_MS + MAX_STEPS * STEP_MS + 100);
    }
    function showAll() { waiting.forEach(show); }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        waiting.forEach(function (u) { if (u.el === en.target) show(u); });
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0 });
    waiting.forEach(function (u) { io.observe(u.el); });

    // Nothing may stay hidden: keyboard focus, the end of the page, printing.
    document.addEventListener('focusin', function (e) {
      waiting.forEach(function (u) { if (!u.done && u.el.contains(e.target)) show(u); });
    });
    window.addEventListener('scroll', function () {
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) showAll();
    }, { passive: true });
    window.addEventListener('beforeprint', showAll);
  }

  // ---------- Background facets and the progress line ----------
  function facets() {
    // No floating shapes behind the page any more (owner, 28 Nov 2026): plain
    // deep black with a fine grain (css/brand.css). Only the progress line stays.
    var bar = null;
    if (document.documentElement.scrollHeight > window.innerHeight * 1.8) {
      bar = document.createElement('div');
      bar.className = 'm-progress';
      bar.setAttribute('aria-hidden', 'true');
      document.body.appendChild(bar);
    }

    var queued = false;
    function frame() {
      queued = false;
      var y = window.scrollY;
      if (bar) {
        var room = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.transform = 'scaleX(' + (room > 0 ? Math.min(1, y / room) : 0).toFixed(4) + ')';
      }
    }
    function ask() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
    if (bar) window.addEventListener('scroll', ask, { passive: true });
    frame();
  }

  // ---------- Home: the spike that lands on "Next up" (rebuilt 3 Dec 2026) ----------
  // The ball leaves the spiker's hand in the opening photo, cuts down through the
  // page as an Ice streak and lands as the "Next up" dot: the dot pops, two rings
  // ripple out and the box takes the hit. Once, under a second; never in calm mode
  // or under reduced motion (css/motion.css hides .m-arc there).
  function arc() {
    var hero = document.querySelector('.g-hero2');
    var tag = hero && hero.querySelector('.g-nextup');
    var img = hero && hero.querySelector('.g-herobg img');
    if (!tag || !img) return;
    var NS = 'http://www.w3.org/2000/svg';
    var wrap = document.createElement('div');
    wrap.className = 'm-arc m-spike';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<svg><defs><linearGradient id="mSpikeG" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#d7e9ec" stop-opacity="0"/>' +
      '<stop offset="0.75" stop-color="#d7e9ec" stop-opacity="0.55"/><stop offset="1" stop-color="#ffffff" stop-opacity="1"/></linearGradient></defs>' +
      '<line class="m-spike-line" stroke="url(#mSpikeG)"/></svg><span class="m-spike-ball"></span><span class="m-ring"></span><span class="m-ring m-ring-2"></span>';
    hero.appendChild(wrap);
    tag.classList.add('m-wait');
    var line = wrap.querySelector('line'), grad = wrap.querySelector('linearGradient'), ball = wrap.querySelector('.m-spike-ball');
    var rings = wrap.querySelectorAll('.m-ring');

    // where the hand is: a fixed point in each photo, mapped through object-fit: cover
    function hand() {
      var tall = /tall/.test(img.currentSrc || img.src), fx = tall ? 0.25 : 0.594, fy = 0.122;
      var r = img.getBoundingClientRect(), nw = img.naturalWidth || (tall ? 640 : 1280), nh = img.naturalHeight || 853;
      var k = Math.max(r.width / nw, r.height / nh), w = nw * k, h = nh * k;
      var pos = getComputedStyle(img).objectPosition.split(' ').map(function (v) { return parseFloat(v) / 100; });
      return { x: r.left + (r.width - w) * (pos[0] || 0) + fx * w, y: r.top + (r.height - h) * (isNaN(pos[1]) ? 0.5 : pos[1]) + fy * h };
    }
    function go() {
      var hb = hero.getBoundingClientRect(), t = tag.getBoundingClientRect(), s = hand();
      var sx = s.x - hb.left, sy = s.y - hb.top, ex = t.left - hb.left + 4, ey = t.top - hb.top + t.height / 2;
      var len = Math.hypot(ex - sx, ey - sy);
      if (!(len > 40)) { done(); return; }
      [['x1', sx], ['y1', sy], ['x2', ex], ['y2', ey]].forEach(function (a) { line.setAttribute(a[0], a[1].toFixed(1)); grad.setAttribute(a[0], a[1].toFixed(1)); });
      line.style.strokeDasharray = len + ' ' + len;
      line.style.strokeDashoffset = len;
      ball.style.left = sx + 'px'; ball.style.top = sy + 'px';
      ball.style.setProperty('--dx', (ex - sx).toFixed(1) + 'px'); ball.style.setProperty('--dy', (ey - sy).toFixed(1) + 'px');
      rings.forEach(function (r) { r.style.left = ex + 'px'; r.style.top = ey + 'px'; });
      line.getBoundingClientRect();
      wrap.classList.add('is-go');                          // streak and ball: 420 ms, speeding up like a spike
      line.style.strokeDashoffset = 0;
      setTimeout(function () {                              // impact
        wrap.classList.add('is-hit');
        line.style.strokeDashoffset = -len;                 // the tail follows the ball into the dot
        tag.classList.remove('m-wait'); tag.classList.add('m-land');
        var box = tag.closest('.g-next2'); if (box) { box.classList.add('m-hit'); setTimeout(function () { box.classList.remove('m-hit'); }, 90); }
        setTimeout(function () { wrap.remove(); }, 900);
      }, 420);
    }
    function done() { tag.classList.remove('m-wait'); wrap.remove(); }
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(function () {
      // after the photo has mostly settled, and only if the top of the page is on screen
      setTimeout(function () { if (window.scrollY > hero.offsetHeight * 0.5) done(); else go(); }, 900);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  // ---------- The owner's sketches draw themselves in (30 Nov 2026) ----------
  // The drawings are traced shapes, not pen strokes, so they are revealed from
  // the top down with a soft pencil edge, once, when they come into view.
  function sketches() {
    var arts = document.querySelectorAll('.br-art, .honour-art');
    if (!arts.length || !window.IntersectionObserver) return;
    // watch the drawing's box, not the drawing: a fully clipped element never "intersects"
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        Array.prototype.forEach.call(e.target.querySelectorAll('.m-draw'), function (a) { a.classList.add('m-drawn'); });
      });
    }, { rootMargin: '0px 0px -10% 0px' });
    Array.prototype.forEach.call(arts, function (a) { a.classList.add('m-draw'); if (a.parentElement) io.observe(a.parentElement); });
  }

  // ---------- Scoreboard numbers count up once (30 Nov 2026) ----------
  var BN = '০১২৩৪৫৬৭৮৯';
  function scoreboard() {
    var nums = document.querySelectorAll('.br-stats b, .br-bignum');
    if (!nums.length || !window.IntersectionObserver) return;
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); count(e.target); } });
    }, { threshold: 0.6 });
    Array.prototype.forEach.call(nums, function (n, i) { n.__mDelay = (i % 4) * 180; io.observe(n); });   // one after another
  }
  function count(el) {
    var text = el.textContent, bangla = /[০-৯]/.test(text);
    var digits = text.replace(/[০-৯]/g, function (d) { return String(BN.indexOf(d)); });
    var m = digits.match(/^(\D*)(\d+)(.*)$/);
    if (!m) return;
    var end = parseInt(m[2], 10), t0 = performance.now() + (el.__mDelay || 0), ms = 2400;   // slow, like a scoreboard (owner, 30 Nov 2026)
    var put = function (v) { var s = String(v); if (bangla) s = s.replace(/\d/g, function (d) { return BN[d]; }); el.textContent = m[1] + s + m[3]; };
    (function step(now) {
      var k = Math.max(0, Math.min(1, (now - t0) / ms)), eased = 1 - Math.pow(1 - k, 4);
      put(Math.round(end * eased));
      if (k < 1) requestAnimationFrame(step); else el.textContent = text;
    })(t0);
  }
})();
