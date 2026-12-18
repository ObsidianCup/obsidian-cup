// Home page: "Glimpse of us" as a strip of film, like a photographer's contact
// sheet (owner chose option B, 1 Dec 2026). Each photo is a frame with its number
// printed on the film edge.
// Movement (rebuilt 3 Dec 2026: it moved in jerky steps): the frames sit on a belt
// that is moved with a GPU transform, so it glides smoothly at any speed. The belt
// holds the frames twice and loops without an end. It drifts slowly in showy mode,
// follows a finger or mouse drag (with a little momentum when let go), and the
// arrows and arrow keys move one frame. Pointing at it or touching it pauses the
// drift; it carries on a few seconds later. Reduced motion or calm mode: no drift.
(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', function () {
    var box = document.querySelector('.g-gallery.fl-film');
    var belt = box && box.querySelector('.g-gallery-track');
    if (!belt) return;
    var frames = Array.prototype.slice.call(belt.children);
    var N = frames.length, count = document.getElementById('galleryCount');
    var calm = !document.documentElement.classList.contains('m-on') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    // film edge print under each frame: "01 · OBSIDIAN CUP · 01A"
    frames.forEach(function (li, i) {
      var n = String(i + 1).padStart(2, '0');
      var edge = document.createElement('span');
      edge.className = 'fl-edge'; edge.setAttribute('aria-hidden', 'true');
      edge.innerHTML = '<b>' + n + '</b><i>OBSIDIAN CUP</i><b>' + n + 'A</b>';
      li.appendChild(edge);
    });
    // the second copy, for the endless loop (hidden from screen readers)
    frames.forEach(function (li) {
      var c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true'); c.classList.add('fl-copy');
      var im = c.querySelector('img'); if (im) { im.alt = ''; im.loading = 'lazy'; }
      belt.appendChild(c);
    });
    // a window around the belt: the belt moves inside it
    var win = document.createElement('div');
    win.className = 'fl-film-window';
    belt.parentNode.insertBefore(win, belt); win.appendChild(belt);
    box.classList.add('fl-film-on');

    var x = 0, setW = 1, step = 1;
    function measure() {
      var gap = parseFloat(getComputedStyle(belt).columnGap) || 0;
      step = frames[0].getBoundingClientRect().width + gap;
      setW = step * N;
    }
    function wrap(v) { v = v % setW; return v > 0 ? v - setW : v; }   // keep x in (-setW, 0]
    var shown = -1;
    function paint() {
      x = wrap(x);
      belt.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
      var c = ((Math.round(-x / step) % N) + N) % N;
      if (c !== shown) {
        shown = c; if (count) count.textContent = (c + 1) + ' / ' + N;
        for (var k = 0; k < 4; k++) { var im = belt.children[(c + k) % (2 * N)].querySelector('img'); if (im && im.loading === 'lazy') im.loading = 'eager'; }
      }
    }
    measure(); paint();
    window.addEventListener('resize', function () { var f = -x / step; measure(); x = -f * step; paint(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); paint(); });

    // ---- moving to a frame (arrows, keys): a short eased glide ----
    var glideId = 0;
    function glideTo(target) {
      var from = x, dist = target - from, id = ++glideId, t0 = 0, dur = calm ? 0 : 520;
      held(4000);
      if (!dur) { x = target; paint(); return; }
      requestAnimationFrame(function f(now) {
        if (id !== glideId) return;
        if (!t0) t0 = now;
        var t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
        x = from + dist * e; paint();
        if (t < 1) requestAnimationFrame(f);
      });
    }
    function stepBy(n) { glideTo((Math.round(x / step) - n) * step); }
    box.querySelectorAll('[data-gallery]').forEach(function (b) {
      b.addEventListener('click', function () { stepBy(b.dataset.gallery === 'next' ? 1 : -1); });
      // keyboard users: the buttons sit at the bottom of a tall section, so bring them into view
      b.addEventListener('focus', function () { if (b.matches(':focus-visible')) b.scrollIntoView({ block: 'nearest' }); });
    });
    belt.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); stepBy(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepBy(-1); }
    });

    // ---- dragging with a finger or mouse; vertical swipes still scroll the page ----
    var down = null, vel = 0, lastX = 0, lastT = 0, coast = 0;
    win.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.pointerType === 'touch') return;   // fingers: touch events below
      glideId++; coast++;
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: '' };
      lastX = e.clientX; lastT = performance.now(); vel = 0; held(Infinity);
    });
    win.addEventListener('pointermove', function (e) {
      if (!down || e.pointerId !== down.id) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.axis && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        down.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (down.axis === 'x') { try { win.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } win.classList.add('is-dragging'); }
      }
      if (down.axis !== 'x') return;
      var now = performance.now(), d = e.clientX - lastX;
      x += d; paint();
      vel = d / Math.max(1, now - lastT) * 16;     // px per frame
      lastX = e.clientX; lastT = now;
    });
    function release(e) {
      if (!down || (e && e.pointerId !== down.id)) return;
      var wasDrag = down.axis === 'x'; down = null; win.classList.remove('is-dragging');
      held(5000);
      if (!wasDrag || calm) return;
      var id = ++coast;                               // a little momentum, then rest on a frame
      requestAnimationFrame(function f() {
        if (id !== coast) return;
        vel *= 0.93; x += vel; paint();
        if (Math.abs(vel) > 0.4) requestAnimationFrame(f);
        else glideTo(Math.round(x / step) * step);
      });
    }
    // fingers (18 Dec 2026: pointer events alone did not move the strip on some phones).
    // Touch events work everywhere; once the swipe is sideways, the page stops scrolling.
    function touchOf(e, id) { for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === id) return e.changedTouches[i]; return null; }
    win.addEventListener('touchstart', function (e) {
      if (down || e.touches.length > 1) return;
      var t = e.changedTouches[0];
      glideId++; coast++;
      down = { id: 't' + t.identifier, tid: t.identifier, x: t.clientX, y: t.clientY, axis: '' };
      lastX = t.clientX; lastT = performance.now(); vel = 0; held(Infinity);
    }, { passive: true });
    win.addEventListener('touchmove', function (e) {
      if (!down || down.tid === undefined) return;
      var t = touchOf(e, down.tid); if (!t) return;
      var dx = t.clientX - down.x, dy = t.clientY - down.y;
      if (!down.axis && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) down.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (down.axis !== 'x') return;
      if (e.cancelable) e.preventDefault();
      var now = performance.now(), d = t.clientX - lastX;
      x += d; paint();
      vel = d / Math.max(1, now - lastT) * 16;
      lastX = t.clientX; lastT = now;
    }, { passive: false });
    function touchDone(e) { if (down && down.tid !== undefined && touchOf(e, down.tid)) release({ pointerId: down.id }); }
    win.addEventListener('touchend', touchDone);
    win.addEventListener('touchcancel', touchDone);
    win.addEventListener('pointerup', release);
    win.addEventListener('pointercancel', release);
    win.addEventListener('lostpointercapture', release);
    win.addEventListener('click', function (e) { if (Math.abs(vel) > 1) e.preventDefault(); }, true);
    win.addEventListener('dragstart', function (e) { e.preventDefault(); });

    // ---- the slow drift (showy mode only), paused while someone uses the strip ----
    var stopUntil = 0, onScreen = false, last = 0;
    function held(ms) { stopUntil = ms === Infinity ? Infinity : performance.now() + ms; }
    win.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') held(Infinity); });
    win.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !down) held(1500); });
    belt.addEventListener('focusin', function () { held(Infinity); });
    belt.addEventListener('focusout', function () { held(3000); });
    if (calm) return;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { onScreen = es[0].isIntersecting; }, { rootMargin: '100px' }).observe(win);
    else onScreen = true;
    var speed = 0;                                     // eases in and out, never jumps
    requestAnimationFrame(function drift(now) {
      var dt = last ? Math.min(50, now - last) : 16; last = now;
      var want = onScreen && !document.hidden && now > stopUntil && !down ? 0.028 : 0;   // px per ms (28 px a second)
      speed += (want - speed) * Math.min(1, dt / 400);
      if (speed > 0.0005 && onScreen) { x -= speed * dt; paint(); }
      requestAnimationFrame(drift);
    });
  });
})();
