// Home page: "Glimpse of us" as a strip of film, like a photographer's contact
// sheet (owner chose option B, 1 Dec 2026). Each photo is a frame with its number
// printed on the film edge. The strip scrolls sideways with a swipe, a trackpad,
// the arrows or the arrow keys; in showy mode it also drifts slowly on its own
// until someone touches it. Reduced motion: no drifting.
(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', function () {
    var box = document.querySelector('.g-gallery.fl-film');
    var track = box && box.querySelector('.g-gallery-track');
    if (!track) return;
    var frames = Array.prototype.slice.call(track.children);
    var N = frames.length, count = document.getElementById('galleryCount');

    // film edge print under each frame: "OBSIDIAN CUP ▸ 07"
    frames.forEach(function (li, i) {
      var n = String(i + 1).padStart(2, '0');
      var edge = document.createElement('span');
      edge.className = 'fl-edge'; edge.setAttribute('aria-hidden', 'true');
      edge.innerHTML = '<b>' + n + '</b><i>OBSIDIAN CUP</i><b>' + n + 'A</b>';
      li.appendChild(edge);
    });

    function frameW() { return frames[0].getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 0); }
    function current() { return Math.max(0, Math.min(N - 1, Math.round(track.scrollLeft / frameW()))); }
    var shown = -1;
    function mark() {
      var c = current();
      if (c === shown) return; shown = c;
      if (count) count.textContent = (c + 1) + ' / ' + N;
      frames.forEach(function (li, i) { var im = li.querySelector('img'); if (Math.abs(i - c) < 4 && im && im.loading === 'lazy') im.loading = 'eager'; });
    }
    var tick = false;
    track.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(function () { tick = false; mark(); }); } }, { passive: true });
    mark();

    function step(n) {
      held();
      var to = Math.max(0, Math.min(N - 1, current() + n));
      track.scrollTo({ left: to * frameW(), behavior: calm ? 'auto' : 'smooth' });
    }
    box.querySelectorAll('[data-gallery]').forEach(function (b) {
      b.addEventListener('click', function () { step(b.dataset.gallery === 'next' ? 1 : -1); });
    });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });

    // slow drift in showy mode, only while the strip is on screen and nobody is using it
    var calm = !document.documentElement.classList.contains('m-on') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var onScreen = false, stopUntil = 0, last = 0, carry = 0, dir = 1;
    function held() { stopUntil = Date.now() + 8000; }
    ['pointerdown', 'wheel', 'touchstart', 'focusin'].forEach(function (ev) { track.addEventListener(ev, held, { passive: true }); });
    track.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') stopUntil = Infinity; });
    track.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') held(); });
    if (calm) return;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { onScreen = es[0].isIntersecting; }, { threshold: 0.2 }).observe(track);
    function drift(now) {
      var dt = last ? Math.min(64, now - last) : 16; last = now;
      if (onScreen && Date.now() > stopUntil && !document.hidden) {
        var end = track.scrollWidth - track.clientWidth;
        carry += dt * 0.03;                               // 30 px a second
        var px = Math.floor(carry); carry -= px;
        if (px) {   // goes to the end, then drifts back the other way
          if (track.scrollLeft >= end - 1) dir = -1; else if (track.scrollLeft <= 0) dir = 1;
          track.scrollLeft += px * dir;
        }
      }
      requestAnimationFrame(drift);
    }
    requestAnimationFrame(drift);
  });
})();
