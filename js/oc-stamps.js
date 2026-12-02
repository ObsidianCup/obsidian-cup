// Badges as retro postage stamps with pixel drawings (owner's idea, 1 Dec 2026).
// Each drawing is a 16 x 16 grid: k = ink, m = middle tone, l = light, a = accent,
// . = stone (the retro paper border is kept). Two stamp sets: the Player set (Ice ink) and the Legacy set (Amber ink).
// ocStamp(id, n, earned) returns the stamp's SVG; the words stay in the page, so Bangla works.
(function () {
  'use strict';
  var PIX = {
    // Player account: a jersey with a number on it
    joined: [
      '................',
      '....kkk..kkk....',
      '..kkmmkkkkmmkk..',
      '.kmmmmllllmmmmk.',
      'kmmmlllllllllmmk',
      'kkkmllllllllmkkk',
      '..kmlllkklllmk..',
      '..kmllkkklllmk..',
      '..kmlllkklllmk..',
      '..kmlllkklllmk..',
      '..kmlllkklllmk..',
      '..kmllkkkkllmk..',
      '..kmllllllllmk..',
      '..kmmmmmmmmmmk..',
      '..kkkkkkkkkkkk..',
      '................'
    ],
    // Profile complete: a plain blocky person, like an empty profile picture
    profile: [
      '................',
      '................',
      '......kkkk......',
      '.....kkkkkk.....',
      '.....kkkkkk.....',
      '.....kkkkkk.....',
      '......kkkk......',
      '................',
      '....kkkkkkkk....',
      '...kkkkkkkkkk...',
      '...kkkkkkkkkk...',
      '...kkkkkkkkkk...',
      '...kkkkkkkkkk...',
      '...kkkkkkkkkk...',
      '................',
      '................'
    ],
    // Face on the card: a camera
    photo: [
      '................',
      '................',
      '.....kkkk.......',
      '..kkkmmmmkkkkk..',
      '.kllllllllllaak.',
      '.kllllkkkkllllk.',
      '.klllkmmmmklllk.',
      '.kllkmmllmmkllk.',
      '.kllkmllllmkllk.',
      '.kllkmmllmmkllk.',
      '.klllkmmmmklllk.',
      '.kllllkkkkllllk.',
      '.kllllllllllllk.',
      '..kkkkkkkkkkkk..',
      '................',
      '................'
    ],
    // ID checked: an ID card with a round tick badge on its corner
    id: [
      '................',
      'kkkkkkkkkkkkk...',
      'k...........k...',
      'k.mmm.kkkkk.k...',
      'k.mkm.......k...',
      'k.mmm.kkk...k...',
      'kmmmmm......k...',
      'k.........kkkk..',
      'k.kkkkkk.kkkkkk.',
      'k.......kkkkkk.k',
      'kkkkkkkkkkkkk.kk',
      '........k.kk.kkk',
      '........kk..kkkk',
      '.........kkkkkk.',
      '..........kkkk..',
      '................'
    ],
    // OG: an obsidian stone, the first of everything
    og: [
      '.......k........',
      '......kak.......',
      '.....kalmk......',
      '....kallmmk...a.',
      '...kalllmmmk.aaa',
      '..kallllmmmmk.a.',
      '.kalllllmmmmmk..',
      'kkkkkkkkkkkkkkk.',
      '.kmmmmmkkkkkkk..',
      '..kmmmmkkkkkk...',
      '...kmmmkkkkk....',
      '....kmmkkkk.....',
      '.....kmkkk......',
      '......kkk.......',
      '.......k........',
      '................'
    ],
    // Veteran: three rank stripes
    veteran: [
      '.k............k.',
      '.kakk......kkak.',
      '..kkaakkkkaakk..',
      '....kkaaaakk....',
      '......kkkk......',
      '.k............k.',
      '.kakk......kkak.',
      '..kkaakkkkaakk..',
      '....kkaaaakk....',
      '......kkkk......',
      '.k............k.',
      '.kmkk......kkmk.',
      '..kkmmkkkkmmkk..',
      '....kkmmmmkk....',
      '......kkkk......',
      '................'
    ],
    // Founding player: a flag planted on the first stone
    founding: [
      '................',
      '...kkkkkkkkk....',
      '...kaaaaaaaak...',
      '...kaallaaaaak..',
      '...kaaaaaaaaak..',
      '...kaaaaaaaak...',
      '...kkkkkkkkk....',
      '...k............',
      '...k............',
      '...k............',
      '...k............',
      '..kkk...........',
      '.kmmmkkkkkkkkk..',
      'kmmmmmmmmmmmmmk.',
      'kkkkkkkkkkkkkkkk',
      '................'
    ]
  };
  var SET = { og: 'legacy', veteran: 'legacy', founding: 'legacy' };
  // One ink per set, on the site's dark stone: Ice for the Player set, Amber for Legacy.
  var INK = {
    player: { k: '#d7e9ec', m: 'rgba(215,233,236,0.42)', w: 'rgba(215,233,236,0.14)', a: '#d7e9ec' },
    legacy: { k: '#f2b84b', m: 'rgba(242,184,75,0.42)', w: 'rgba(242,184,75,0.14)', a: '#f2b84b' }
  };

  function pixels(rows, c) {
    var out = '';
    rows.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) {
        var ch = row[x];
        if (ch === '.' || ch === 'l' || !c[ch]) continue;       // light parts are left as stone
        var w = 1; while (row[x + w] === ch) w++;               // runs become one rectangle
        out += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="1" fill="' + c[ch] + '"/>';
        x += w - 1;
      }
    });
    return out;
  }

  // The stamp: paper with round punched edges (the retro border), dark stone inside
  // with a hairline frame, the pixel drawing, its number and the name along the bottom.
  // Locked stamps: grey paper and only a faint drawing.
  function stamp(id, n, earned, back) {
    var rows = PIX[id]; if (!rows) return '';
    var set = SET[id] || 'player', c = INK[set], i, holes = '';
    for (i = 0; i < 9; i++) holes += '<circle cx="' + (4 + i * 8) + '" cy="0" r="2.4"/><circle cx="' + (4 + i * 8) + '" cy="96" r="2.4"/>';
    for (i = 0; i < 12; i++) holes += '<circle cx="0" cy="' + (4 + i * 8) + '" r="2.4"/><circle cx="72" cy="' + (4 + i * 8) + '" r="2.4"/>';
    var num = String(n || '').padStart(2, '0'), mid = 'ocs-' + id + (earned ? '-on' : '-off') + (back ? '-b' : '');
    var paper = earned ? (set === 'legacy' ? '#efe4cc' : '#e4ecec') : '#3a4346';
    var line = earned ? c.m : 'rgba(167,176,178,0.28)';
    return '<svg class="oc-stamp oc-stamp-' + set + (earned ? ' is-earned' : ' is-locked') + '" viewBox="0 0 72 96" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs><mask id="' + mid + '"><rect width="72" height="96" fill="#fff"/><g fill="#000">' + holes + '</g></mask>' +
      '<linearGradient id="' + mid + '-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#172023"/><stop offset="1" stop-color="#0d1214"/></linearGradient></defs>' +
      '<g mask="url(#' + mid + ')"><rect width="72" height="96" fill="' + paper + '"/></g>' +
      '<rect x="6" y="6" width="60" height="84" fill="url(#' + mid + '-g)"/>' +
      '<rect x="8.5" y="8.5" width="55" height="79" fill="none" stroke="' + line + '" stroke-width="0.8"' + (earned ? '' : ' stroke-dasharray="2 2"') + '/>' +
      (back ? '' : '<g transform="translate(12 20) scale(3)" shape-rendering="crispEdges" opacity="' + (earned ? 1 : 0.28) + '">' + pixels(rows, earned ? c : INK.player) + '</g>' +
      '<text x="12" y="17" font-family="Unbounded, sans-serif" font-size="5" font-weight="600" fill="' + (earned ? c.k : '#6f7a7d') + '">' + num + '</text>') +
      logo(36, 81, earned ? c.k : '#5c6669', mid) +
      '</svg>';
  }

  // The OC mark (assets/logo-oc.svg), small, centred at x, y.
  function logo(x, y, ink, mid) {
    var k = 0.075, w = 140 * k, h = 100 * k;
    return '<g transform="translate(' + (x - w / 2) + ' ' + (y - h / 2) + ') scale(' + k + ')" opacity="0.85">' +
      '<mask id="' + mid + '-oc" maskUnits="userSpaceOnUse" x="0" y="0" width="140" height="100"><rect width="140" height="100" fill="#fff"/><circle cx="47" cy="50" r="40" fill="#000"/><polygon points="123.7,26.0 110.1,14.9 114.0,34.7" fill="#000"/></mask>' +
      '<path d="M113.68,67.36 A27,27 0 1 1 113.68,32.64" fill="none" stroke="' + ink + '" stroke-width="18" mask="url(#' + mid + '-oc)"/>' +
      '<circle cx="47" cy="50" r="27" fill="none" stroke="' + ink + '" stroke-width="18"/></g>';
  }

  // My account: turn each badge into a stamp you can tap to flip. The back holds
  // the badge's name, whether it is earned and how to get it. Called whenever the
  // badges are worked out again; a stamp is only redrawn when its state changes.
  function sync(list) {
    if (!list) return;
    var order = Object.keys(PIX);
    list.querySelectorAll('.pp-badge[data-badge]').forEach(function (li) {
      var id = li.dataset.badge, n = order.indexOf(id) + 1;
      if (n < 1) return;
      var btn = li.querySelector('.pp-flip');
      if (!btn) {
        var name = li.querySelector('.pp-badge-name'), how = li.querySelector('.pp-badge-how');
        btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'pp-flip'; btn.setAttribute('aria-pressed', 'false');
        btn.innerHTML = '<span class="pp-flip-in"><span class="pp-flip-face pp-flip-front" aria-hidden="true"></span>' +
          '<span class="pp-flip-face pp-flip-back"><span class="pp-flip-paper" aria-hidden="true"></span><span class="pp-flip-text">' +
          '<b data-t="' + (name ? name.dataset.t : '') + '"></b><span class="pp-flip-state"></span></span></span></span>';
        if (how) btn.querySelector('.pp-flip-text').appendChild(how);
        btn.addEventListener('click', function () { btn.setAttribute('aria-pressed', btn.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); });
        var ic = li.querySelector('.pp-badge-ic');
        if (ic) ic.replaceWith(btn); else li.insertBefore(btn, li.firstChild);
        li.classList.add('pp-stamp');
      }
      var on = li.classList.contains('is-earned'), was = btn.dataset.on;
      if (was === String(on)) return;
      btn.dataset.on = String(on);
      btn.querySelector('.pp-flip-front').innerHTML = stamp(id, n, on);
      btn.querySelector('.pp-flip-paper').innerHTML = stamp(id, n, on, true);
      var st = btn.querySelector('.pp-flip-state');
      st.setAttribute('data-t', on ? 'ppEarned' : 'ppLocked');
      if (typeof ocApplyText === 'function') ocApplyText(btn);
    });
    if (window.ocBadgeCount) window.ocBadgeCount();
  }

  window.ocStamp = stamp;
  window.ocStampSync = sync;
  window.OC_STAMP_IDS = Object.keys(PIX);
})();
