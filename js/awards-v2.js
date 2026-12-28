// Volleyball page, easier to read (sample 20 Dec 2026):
// - each season's individual awards: one tab per category, four award tiles under it
//   (MVP first and larger, with the award's drawing), instead of long rows of names;
// - each season's team list folds away under "Teams";
// - the gallery shows the first photos and a button for the rest.
// Without scripts the page's own markup (one column per category, every photo) stays as it is.
(function () {
  'use strict';
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var uid = 0;
  function awards() {
    document.querySelectorAll('.g-awards:not(.g-teams) .g-award-cols').forEach(function (box) {
      var cols = Array.prototype.slice.call(box.querySelectorAll('.g-award-col'));
      if (!cols.length || !box.querySelector('.br-award')) return;
      var wrap = el('div', 'aw2');
      var tabs = null, panels = [];
      if (cols.length > 1) { tabs = el('div', 'aw2-tabs'); tabs.setAttribute('role', 'tablist'); wrap.appendChild(tabs); }
      cols.forEach(function (c, i) {
        var h = c.querySelector('h4'), name = h ? h.textContent.trim() : '';
        var id = 'aw2-' + (++uid);
        var panel = el('div', 'aw2-panel'); panel.id = id;
        c.querySelectorAll('.br-award').forEach(function (a) {
          var t = (a.className.match(/br-award-(\w+)/) || [])[1] || '';
          var tile = el('div', 'aw2-tile br-award-' + t);
          var art = el('span', 'aw2-art'); art.setAttribute('aria-hidden', 'true'); tile.appendChild(art);
          var dt = a.querySelector('dt'), dd = a.querySelector('dd');
          tile.appendChild(el('span', 'aw2-award', dt ? dt.textContent.trim() : ''));
          tile.appendChild(el('span', 'aw2-name', dd ? dd.textContent.trim() : ''));
          panel.appendChild(tile);
        });
        if (tabs) {
          var b = el('button', 'aw2-tab', name); b.type = 'button';
          b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', id); b.id = id + '-t';
          panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', b.id);
          tabs.appendChild(b);
        } else { panel.setAttribute('aria-label', name); }
        panels.push(panel); wrap.appendChild(panel);
      });
      if (tabs) {
        var btns = Array.prototype.slice.call(tabs.children);
        var pick = function (k, focus) {
          btns.forEach(function (b, i) { var on = i === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; panels[i].hidden = !on; });
          if (focus) btns[k].focus();
        };
        btns.forEach(function (b, i) {
          b.addEventListener('click', function () { pick(i); });
          b.addEventListener('keydown', function (e) {
            var j = null;
            if (e.key === 'ArrowRight') j = (i + 1) % btns.length;
            if (e.key === 'ArrowLeft') j = (i - 1 + btns.length) % btns.length;
            if (e.key === 'Home') j = 0;
            if (e.key === 'End') j = btns.length - 1;
            if (j !== null) { e.preventDefault(); pick(j, true); }
          });
        });
        pick(0);
      }
      box.hidden = true;
      box.parentNode.insertBefore(wrap, box.nextSibling);
    });
  }
  function teams() {
    document.querySelectorAll('.g-awards.g-teams').forEach(function (t) {
      var h = t.querySelector('h3'); if (!h) return;
      var n = 0;
      t.querySelectorAll('.g-teamlist').forEach(function (p) { n += p.textContent.split(',').filter(function (x) { return x.trim(); }).length; });
      var d = el('details', 'aw2-teams');
      var s = el('summary', null);
      s.appendChild(el('span', 'aw2-teams-t', h.textContent.trim()));
      var c = el('span', 'aw2-teams-n');
      var count = function () { c.textContent = document.documentElement.lang === 'bn' ? String(n).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }) : String(n); };
      count(); document.addEventListener('oc:site-language', count);
      s.appendChild(c);
      d.appendChild(s);
      // the heading stays for screen readers (the summary shows its text), so the outline keeps h2, h3, h4
      h.className = 'fl-sr';
      while (t.firstChild) d.appendChild(t.firstChild);
      t.appendChild(d);
      t.insertBefore(h, d);
    });
  }
  function gallery() {
    var list = document.querySelector('.vb-gallery'), btn = document.querySelector('.vb-more');
    if (!list || !btn) return;
    var first = parseInt(list.getAttribute('data-more'), 10) || 9;
    var items = Array.prototype.slice.call(list.children);
    if (items.length <= first) return;
    items.forEach(function (li, i) { if (i >= first) li.hidden = true; });
    btn.hidden = false;
    btn.addEventListener('click', function () {
      items.forEach(function (li) { li.hidden = false; });
      btn.remove();
      var next = items[first] && items[first].querySelector('img'); if (next) { next.setAttribute('tabindex', '-1'); next.focus({ preventScroll: true }); }
    });
  }
  function run() { awards(); teams(); gallery(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
