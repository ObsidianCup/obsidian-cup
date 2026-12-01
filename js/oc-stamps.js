// Badges as retro postage stamps with pixel drawings (owner's idea, 1 Dec 2026).
// Each drawing is a 16 x 16 grid: k = ink, m = middle tone, l = light, a = accent,
// . = paper. Two stamp sets: the Player set (ice blue) and the Legacy set (amber).
// ocStamp(id, n) returns the stamp's SVG; the words stay in the page, so Bangla works.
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
    // Profile complete: a form with every line filled and a full bar
    profile: [
      '................',
      '...kkkkkkkkkk...',
      '...kllllllllk...',
      '...kl.kk.mmlk...',
      '...kl.kk.mmlk...',
      '...kllllllllk...',
      '...klmmmmmmlk...',
      '...kllllllllk...',
      '...klmmmmmllk...',
      '...kllllllllk...',
      '...klmmmmmmlk...',
      '...kllllllllk...',
      '...klaaaaaalk...',
      '...kllllllllk...',
      '...kkkkkkkkkk...',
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
    // ID checked: an ID card with a face and a tick
    id: [
      '................',
      '................',
      'kkkkkkkkkkkkkk..',
      'kllllllllllllk..',
      'klmmmllkkkkllk..',
      'klmkmllllllllk..',
      'klmmmllkkkllkkkk',
      'klmmmllllllkaaak',
      'kmmmmmllllkaakak',
      'kllllllllllkakak',
      'kkkkkkkkkkkkaaak',
      '...........kkkk.',
      '................',
      '................',
      '................',
      '................'
    ],
    // First tournament: the ball above the net
    team: [
      '.....kkkkkk.....',
      '....kwwwkwmk....',
      '...kwwwwkwmmk...',
      '...kkwwkwwmmk...',
      '...kwkkwwmmkk...',
      '...kwwwkkkkmk...',
      '...kwwwwwwkak...',
      '....kwwwwwak....',
      '.....kkkkkk.....',
      '................',
      'kkkkkkkkkkkkkkkk',
      'kmlmlmlmlmlmlmlk',
      'klmlmlmlmlmlmlmk',
      'kkkkkkkkkkkkkkkk',
      'k..............k',
      'k..............k'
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
  var INK = {
    player: { k: '#16313a', m: '#5e8d98', l: '#d7e9ec', a: '#f2b84b', w: '#ffffff', p: '#eeeae3', band: '#16313a' },
    legacy: { k: '#3b2608', m: '#b9822a', l: '#f6e2b3', a: '#f2b84b', w: '#fffaf0', p: '#f3ece0', band: '#3b2608' }
  };

  function pixels(rows, c) {
    var out = '';
    rows.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) {
        var ch = row[x];
        if (ch === '.') continue;
        // runs of the same colour become one rectangle (fewer shapes)
        var w = 1; while (row[x + w] === ch) w++;
        out += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="1" fill="' + c[ch] + '"/>';
        x += w - 1;
      }
    });
    return out;
  }

  // The stamp: paper with punched edges, a coloured frame, the drawing, a net-pattern band.
  function stamp(id, n, year) {
    var rows = PIX[id]; if (!rows) return '';
    var set = SET[id] || 'player', c = INK[set];
    var holes = '', i;
    for (i = 0; i < 9; i++) { holes += '<circle cx="' + (4 + i * 8.5) + '" cy="0" r="2.6"/><circle cx="' + (4 + i * 8.5) + '" cy="96" r="2.6"/>'; }
    for (i = 0; i < 11; i++) { holes += '<circle cx="0" cy="' + (5 + i * 8.6) + '" r="2.6"/><circle cx="72" cy="' + (5 + i * 8.6) + '" r="2.6"/>'; }
    var band = '';
    for (i = 0; i < 26; i++) band += '<rect x="' + (9 + i * 2) + '" y="' + (i % 2 ? 77 : 78) + '" width="1" height="1"/>';
    var num = String(n || '').padStart(2, '0');
    return '<svg class="oc-stamp oc-stamp-' + set + '" viewBox="0 0 72 96" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" shape-rendering="crispEdges">' +
      '<defs><mask id="ocsm-' + id + '"><rect width="72" height="96" fill="#fff"/><g fill="#000">' + holes + '</g></mask></defs>' +
      '<g mask="url(#ocsm-' + id + ')"><rect class="oc-stamp-paper" width="72" height="96" fill="' + c.p + '"/></g>' +
      '<rect x="6" y="7" width="60" height="82" fill="none" stroke="' + c.k + '" stroke-width="2"/>' +
      '<rect class="oc-stamp-sky" x="9" y="10" width="54" height="64" fill="' + c.l + '"/>' +
      '<g class="oc-stamp-px" transform="translate(12 18) scale(3)">' + pixels(rows, c) + '</g>' +
      '<g fill="' + c.k + '">' + band + '</g>' +
      '<text x="11" y="17" font-family="Unbounded, sans-serif" font-size="5" font-weight="600" fill="' + c.k + '">' + num + '</text>' +
      '<text x="61" y="17" text-anchor="end" font-family="Unbounded, sans-serif" font-size="4" font-weight="600" fill="' + c.k + '">OC</text>' +
      '<text x="36" y="86.5" text-anchor="middle" font-family="Unbounded, sans-serif" font-size="3.6" font-weight="600" letter-spacing="0.5" fill="' + c.k + '">OBSIDIAN CUP</text>' +
      (year ? mark(year, c.k) : '') +
      '</svg>';
  }

  // The postmark printed over the stamp once it is earned (kept inside the paper).
  function mark(y, ink) {
    var w = '';
    for (var i = 0; i < 3; i++) w += '<path d="M10 ' + (60 + i * 5) + ' q4 -2.5 8 0 t8 0 t8 0" />';
    return '<g class="oc-postmark" opacity="0.6" transform="rotate(-12 44 64)"><g fill="none" stroke="' + ink + '" stroke-width="1.1">' +
      '<circle cx="44" cy="64" r="13"/><circle cx="44" cy="64" r="9" stroke-width="0.6"/>' + w + '</g>' +
      '<text x="44" y="63" text-anchor="middle" font-family="Unbounded, sans-serif" font-size="3.6" font-weight="600" fill="' + ink + '">DHAKA</text>' +
      '<text x="44" y="68" text-anchor="middle" font-family="Unbounded, sans-serif" font-size="3.6" font-weight="600" fill="' + ink + '">' + y + '</text></g>';
  }

  window.ocStamp = stamp;
  window.OC_STAMP_IDS = Object.keys(PIX);
})();
