// Individual awards, one row per award (owner, 28 Nov 2026): the drawing for
// each award (setter = set, receiver = dig, spiker = spike jump, MVP = all
// three) shows once at the start of its row, with the winner of every category
// beside it. The page's own markup (one column per category) stays as it is
// for anyone without scripts; this only rearranges it.
(function () {
  'use strict';
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function build() {
    document.querySelectorAll('.g-awards:not(.g-teams) .g-award-cols').forEach(function (box) {
      var cols = Array.prototype.slice.call(box.querySelectorAll('.g-award-col'));
      if (!cols.length || !box.querySelector('.br-award')) return;
      var cats = cols.map(function (c) { var h = c.querySelector('h4'); return h ? h.textContent.trim() : ''; });
      var types = [];
      cols.forEach(function (c) {
        c.querySelectorAll('.br-award').forEach(function (a) {
          var t = (a.className.match(/br-award-(\w+)/) || [])[1];
          if (t && types.indexOf(t) < 0) types.push(t);
        });
      });
      var table = el('div', 'br-arows');
      table.style.setProperty('--cats', cols.length);
      types.forEach(function (t) {
        var row = el('div', 'br-arow br-award-' + t);
        var head = el('div', 'br-ahead');
        var art = el('span', 'br-aart'); art.setAttribute('aria-hidden', 'true'); head.appendChild(art);
        var first = box.querySelector('.br-award-' + t + ' dt');
        head.appendChild(el('span', 'br-atitle', first ? first.textContent.trim() : ''));
        row.appendChild(head);
        cols.forEach(function (c, i) {
          var a = c.querySelector('.br-award-' + t + ' dd');
          var cell = el('div', 'br-acell');
          if (cats.length > 1) cell.appendChild(el('span', 'br-acat', cats[i]));
          cell.appendChild(el('span', 'br-aname', a ? a.textContent.trim() : '—'));
          row.appendChild(cell);
        });
        table.appendChild(row);
      });
      box.hidden = true;
      box.parentNode.insertBefore(table, box.nextSibling);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
