// SAMPLE (28 Nov 2026): My account overview as a game-style player profile.
// Runs after js/account-sections.js. It only moves existing parts of the
// player card (same ids, so js/account.js keeps filling them) and adds a
// badges row. Badges are worked out from what the page already shows:
// nothing is invented, locked badges say how to earn them.
(function () {
  'use strict';
  function $(q, r) { return (r || document).querySelector(q); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function T(k) { return '<span data-t="' + k + '"></span>'; }

  // project SVG icons (24px, stroke)
  var IC = {
    joined: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M9 12l2 2 4-4"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    photo: '<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>',
    id: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2.5"/><path d="M14 10h4M14 14h3"/>',
    team: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>'
  };
  var BADGES = [
    { id: 'joined', name: 'ppBJoined', how: 'ppBJoinedHow', earned: function () { return !!($('#pcCode') && $('#pcCode').textContent.trim()); } },
    { id: 'profile', name: 'ppBProfile', how: 'ppBProfileHow', earned: function () { var c = $('#checklist'); return !!c && c.children.length > 0 && !c.querySelector('.acct-dot:not(.is-done):not(.is-soon)'); } },
    { id: 'photo', name: 'ppBPhoto', how: 'ppBPhotoHow', earned: function () { var i = $('#pcImg'); return !!i && !i.hidden; } },
    { id: 'id', name: 'ppBId', how: 'ppBIdHow', earned: function () { var b = $('#pcId'); return !!b && b.classList.contains('is-ok'); } },
    { id: 'team', name: 'ppBTeam', how: 'ppBTeamHow', earned: function () { return !!$('#pcTeams .acct-pc-teams'); } }
  ];

  document.addEventListener('DOMContentLoaded', function () {
    var card = $('#playerCard'), panel = $('#p-overview');
    if (!card || !panel) return;
    document.body.classList.add('pp');

    // the big card: number, photo, name, code
    var hero = el('div', 'pp-hero');
    card.parentNode.insertBefore(hero, card);
    hero.appendChild(card);

    var side = el('div', 'pp-side');
    hero.appendChild(side);

    // numbers
    var stats = el('section', 'pp-block pp-stats', '<h2 class="pp-h">' + T('ppStats') + '</h2>');
    stats.appendChild($('#pcStats'));
    stats.appendChild($('#pcSports'));
    var empty = $('#pcEmpty');
    stats.appendChild(empty);
    var go = el('a', 'acct-btn acct-btn-small pp-stats-go', T('ppStatsGo')); go.href = '#x-sports';
    stats.appendChild(go);
    side.appendChild(stats);

    // current tournament
    var now = card.querySelector('.acct-pc-now');
    if (now) { now.classList.add('pp-block'); side.appendChild(now); }

    // badges
    var badges = el('section', 'pp-block pp-badges', '<div class="pp-badges-head"><h2 class="pp-h">' + T('ppBadges') + '</h2><p class="acct-muted" data-t="ppBadgesNote"></p></div>');
    var list = el('ul', 'pp-badge-list');
    BADGES.forEach(function (b) {
      var li = el('li', 'pp-badge', '<span class="pp-badge-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + IC[b.id] + '</svg></span>' +
        '<span class="pp-badge-name" data-t="' + b.name + '"></span><span class="pp-badge-how" data-t="' + b.how + '"></span><span class="pp-badge-lock" data-t="ppLocked"></span>');
      li.dataset.badge = b.id;
      list.appendChild(li);
    });
    badges.appendChild(list);
    panel.insertBefore(badges, hero.nextSibling);

    ocApplyText(hero); ocApplyText(badges);

    // The player card is the player's ID: it only shows. Changing the photo lives
    // in Profile, in its own "Profile picture" section (owner, 29 Nov 2026).
    var profilePanel = $('#p-profile'), form = $('#profileForm');
    var photoCtl = $('#photoCtl'), photoHint = card.querySelector('.acct-hint[data-t="photoHint"]'), photoMsg = $('#photoMsg');
    if (profilePanel && form && photoCtl) {
      var pcard = el('section', 'acct-card pp-photo-card', '<h2 data-t="ppPhotoTitle"></h2>');
      pcard.setAttribute('aria-labelledby', 'ppPhotoTitle');
      pcard.querySelector('h2').id = 'ppPhotoTitle';
      var row = el('div', 'pp-photo-row');
      var preview = el('div', 'pp-photo-preview', '<span aria-hidden="true"></span><img alt="" hidden />');
      var side = el('div', 'pp-photo-side');
      side.appendChild(photoCtl);
      if (photoHint) side.appendChild(photoHint);
      if (photoMsg) side.appendChild(photoMsg);
      row.appendChild(preview); row.appendChild(side); pcard.appendChild(row);
      profilePanel.insertBefore(pcard, form);
      ocApplyText(pcard);
      // the preview mirrors the photo (or initial) shown on the card
      var srcImg = $('#pcImg'), srcInit = $('#pcInitials'), pImg = preview.querySelector('img'), pInit = preview.querySelector('span');
      var mirror = function () {
        pInit.textContent = srcInit ? srcInit.textContent : '';
        if (srcImg && !srcImg.hidden && srcImg.getAttribute('src')) { pImg.src = srcImg.getAttribute('src'); pImg.hidden = false; } else { pImg.hidden = true; }
      };
      mirror();
      [srcImg, srcInit].forEach(function (n) { if (n) new MutationObserver(mirror).observe(n, { attributes: true, childList: true, characterData: true, subtree: true }); });
    }

    function update() {
      BADGES.forEach(function (b) { var li = list.querySelector('[data-badge="' + b.id + '"]'); li.classList.toggle('is-earned', b.earned()); });
      // only touch an attribute when it changes, or the observer below would wake itself forever
      if (go.hidden !== !!empty.hidden) go.hidden = !!empty.hidden;
    }
    update();
    new MutationObserver(update).observe($('[data-view="app"]'), { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  });
})();
