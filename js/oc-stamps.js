// Badges as retro postage stamps with pixel drawings (owner's idea, 1 Dec 2026).
// Each drawing is a 16 x 16 grid: k = ink, m = middle tone, l = light, a = accent,
// . = stone. Two stamp sets: the Player set (Ice ink) and the Legacy set (Amber ink).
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

  // The stamp: dark stone with punched edges, a hairline frame, the pixel drawing,
  // its number and the name along the bottom. Locked stamps keep only a faint drawing.
  function stamp(id, n, earned) {
    var rows = PIX[id]; if (!rows) return '';
    var set = SET[id] || 'player', c = INK[set], i, holes = '';
    for (i = 0; i < 9; i++) holes += '<rect x="' + (2.5 + i * 8.5) + '" y="-2" width="4" height="4"/><rect x="' + (2.5 + i * 8.5) + '" y="94" width="4" height="4"/>';
    for (i = 0; i < 11; i++) holes += '<rect x="-2" y="' + (3.5 + i * 8.6) + '" width="4" height="4"/><rect x="70" y="' + (3.5 + i * 8.6) + '" width="4" height="4"/>';
    var num = String(n || '').padStart(2, '0'), mid = 'ocs-' + id + (earned ? '-on' : '-off');
    var line = earned ? c.m : 'rgba(167,176,178,0.28)';
    return '<svg class="oc-stamp oc-stamp-' + set + (earned ? ' is-earned' : ' is-locked') + '" viewBox="0 0 72 96" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" shape-rendering="crispEdges">' +
      '<defs><mask id="' + mid + '"><rect width="72" height="96" fill="#fff"/><g fill="#000">' + holes + '</g></mask>' +
      '<linearGradient id="' + mid + '-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#172023"/><stop offset="1" stop-color="#0d1214"/></linearGradient></defs>' +
      '<g mask="url(#' + mid + ')"><rect width="72" height="96" fill="url(#' + mid + '-g)"/></g>' +
      '<rect x="5.5" y="5.5" width="61" height="85" fill="none" stroke="' + line + '" stroke-width="1"' + (earned ? '' : ' stroke-dasharray="2 2"') + '/>' +
      '<g transform="translate(12 20) scale(3)" opacity="' + (earned ? 1 : 0.22) + '">' + pixels(rows, earned ? c : INK.player) + '</g>' +
      '<text x="10" y="15" font-family="Unbounded, sans-serif" font-size="5" font-weight="600" fill="' + (earned ? c.k : '#6f7a7d') + '">' + num + '</text>' +
      '<rect x="10" y="78" width="52" height="0.6" fill="' + line + '"/>' +
      '<text x="36" y="85.5" text-anchor="middle" font-family="Unbounded, sans-serif" font-size="3.4" font-weight="500" letter-spacing="0.9" fill="' + (earned ? '#a7b0b2' : '#5c6669') + '">OBSIDIAN CUP</text>' +
      '</svg>';
  }

  window.ocStamp = stamp;
  window.OC_STAMP_IDS = Object.keys(PIX);
})();
