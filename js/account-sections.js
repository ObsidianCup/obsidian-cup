// Account page in sections (owner approved 18 Nov 2026).
// Overview, Profile, Team (coming soon), Settings, Privacy and data.
// It only moves the existing cards into sections and shows one section at a
// time, so js/account.js keeps working exactly as before. The address keeps the
// section (#profile, #team...), so the back button and shared links work.
// It also picks the line art on the player card from the sports the player
// plays (the owner's own drawings).
(function () {
  'use strict';
  // labels are text keys in js/oc-accounts.js (English and Bangla)
  var SECTIONS = [
    { id: 'overview', key: 'secHome' },        // "Home" (the address stays #overview so old links work)
    { id: 'profile', key: 'secProfile' },
    { id: 'team', key: 'secTeam' },
    { id: 'trophies', key: 'secTrophies' },    // Trophy room: badges, honours, story, numbers (14 Dec 2026)
    { id: 'settings', key: 'secSettings' }     // Settings and privacy together; #privacy still opens it
  ];
  var ALIAS = { privacy: 'settings' };
  function T(key) { return '<span data-t="' + key + '"></span>'; }

  function $(q, root) { return (root || document).querySelector(q); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  document.addEventListener('DOMContentLoaded', function () {
    var app = $('[data-view="app"]');
    if (!app) return;
    var codeCard = $('#codeValue') && $('#codeValue').closest('.acct-card');

    // ---------- section links ----------
    var nav = el('nav', 'acctx-tabs');
    nav.setAttribute('aria-label', t('secNavLabel'));
    SECTIONS.forEach(function (s) {
      var a = el('a', null, T(s.key));   // the Team tab is live (account-team.js, 026)
      a.href = '#' + s.id; a.dataset.section = s.id;
      nav.appendChild(a);
    });

    // ---------- sections ----------
    var panels = {};
    SECTIONS.forEach(function (s) {
      var p = el('section', 'acctx-panel');
      p.id = 'p-' + s.id; p.dataset.panel = s.id; p.setAttribute('aria-label', t(s.key)); p.tabIndex = -1;
      panels[s.id] = p;
    });
    function move(id, ids) { ids.forEach(function (q) { var n = typeof q === 'string' ? $(q) : q; if (n) panels[id].appendChild(n); }); }

    move('overview', ['#unfinishedCard', '#playerCard', '#trophyCard', '#storyCard', '#checklistCard', '#laterCard', '#ageNote']);
    // One "Next steps" box on Home (14 Dec 2026): the profile checklist, then "Before your first
    // tournament" underneath, instead of two separate cards. js/account.js still fills and hides each part.
    (function () {
      var cl = $('#checklistCard', panels.overview), later = $('#laterCard', panels.overview);   // not in the page yet
      if (!cl || !later) return;
      var box = el('section', 'acct-card acctx-next');
      box.setAttribute('aria-labelledby', 'nextStepsTitle');
      box.appendChild(el('h2', null, T('nextSteps'))).id = 'nextStepsTitle';
      cl.parentNode.insertBefore(box, cl);
      box.appendChild(cl); box.appendChild(later);
      cl.classList.add('acctx-part'); later.classList.add('acctx-part');
      var h = cl.querySelector('h2'); if (h) { var h3 = el('h3', 'acctx-part-title'); h3.setAttribute('data-t', h.getAttribute('data-t')); h.replaceWith(h3); }
      h = later.querySelector('h2'); if (h) { var h4 = el('h3', 'acctx-part-title'); h4.setAttribute('data-t', h.getAttribute('data-t')); h.replaceWith(h4); }
    })();
    move('profile', ['#idCard', '#profileForm']);

    panels.team.appendChild(el('div', 'acct-card acctx-team', [
      '<span class="acctx-art acctx-art-set" aria-hidden="true"></span>',
      '<p class="acctx-badge" data-t="teamBadge"></p>',
      '<h2 data-t="teamTitle"></h2>',
      '<p class="acctx-lead" data-t="teamLead"></p>',
      '<ol class="acctx-steps">',
      '<li><strong data-t="teamStep1Title"></strong> ' + T('teamStep1') + '</li>',
      '<li><strong data-t="teamStep2Title"></strong> ' + T('teamStep2') + '</li>',
      '<li><strong data-t="teamStep3Title"></strong> ' + T('teamStep3') + '</li>',
      '</ol>',
      '<p class="acct-muted" data-t="teamUntil"></p>',
      '<a class="acct-btn acct-btn-small" href="#profile" data-t="teamGo"></a>'
    ].join('')));

    panels.settings.appendChild(el('h2', 'acctx-panel-title', T('secSettings')));
    move('settings', [codeCard]);
    panels.settings.appendChild(el('div', 'acct-card', [
      '<h2 data-t="langTitle"></h2>',
      '<p class="acct-muted" data-t="langNote"></p>',
      '<div class="acctx-langs"><button type="button" class="acct-btn acct-btn-ghost acct-btn-small" data-acctx-lang="en">English</button>',
      '<button type="button" class="acct-btn acct-btn-ghost acct-btn-small" data-acctx-lang="bn" lang="bn">বাংলা</button></div>'
    ].join('')));
    panels.settings.appendChild(el('div', 'acct-card', [
      '<h2 data-t="logoutTitle"></h2>',
      '<p class="acct-muted" data-t="logoutNote"></p>',
      '<button type="button" class="acct-btn acct-btn-ghost acct-btn-small" data-acctx-signout data-t="signOut"></button>'
    ].join('')));

    panels.settings.appendChild(el('div', 'acct-card', [
      '<h2 data-t="privWho"></h2>',
      '<ul class="acctx-facts">',
      '<li><strong data-t="privPhotoT"></strong> ' + T('privPhoto') + '</li>',
      '<li><strong data-t="privIdT"></strong> ' + T('privId') + '</li>',
      '<li><strong data-t="privPublicT"></strong> ' + T('privPublicA') + ' <a href="#profile" data-t="secProfile"></a>' + T('privPublicB') + '</li>',
      '</ul>',
      '<p class="acct-muted">' + T('privMoreA') + ' <a href="legal.html" data-t="privMoreLink"></a>' + T('privMoreB') + '</p>'
    ].join('')));
    var pv = panels.settings.querySelector('[data-t="privWho"]'); if (pv) pv.parentNode.id = 'x-privacy';
    move('settings', ['#deleteCard']);
    panels.trophies.appendChild(el('h2', 'acctx-panel-title', T('secTrophies')));

    // place: links, then the sections, after the welcome and messages
    var after = $('#appMsg');
    after.insertAdjacentElement('afterend', nav);
    var holder = el('div', 'acctx-panels');
    SECTIONS.forEach(function (s) { holder.appendChild(panels[s.id]); });
    nav.insertAdjacentElement('afterend', holder);
    ocApplyText(nav); ocApplyText(holder);
    // Phones and tablets: the tabs are a bar fixed along the bottom. <main> is its own layer, so the bar
    // lives directly in <body> there (otherwise the tilting player card can cover it).
    var phoneBar = window.matchMedia('(max-width: 1023px)');
    function placeNav() {
      if (phoneBar.matches && nav.parentNode !== document.body) { document.body.appendChild(nav); nav.classList.add('acctx-bar'); }
      else if (!phoneBar.matches && nav.parentNode === document.body) { holder.insertAdjacentElement('beforebegin', nav); nav.classList.remove('acctx-bar'); }
      nav.hidden = app.hidden;
    }
    placeNav();
    if (phoneBar.addEventListener) phoneBar.addEventListener('change', placeNav);
    new MutationObserver(placeNav).observe(app, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('oc:language', function () { nav.setAttribute('aria-label', t('secNavLabel')); SECTIONS.forEach(function (s) { panels[s.id].setAttribute('aria-label', t(s.key)); }); });

    // ---------- show one section ----------
    function current() { var h = (location.hash || '').slice(1); h = ALIAS[h] || h; return panels[h] ? h : 'overview'; }
    // Trophy room: the pieces other scripts build on Home are moved in once they exist.
    setTimeout(function () {
      ['.pp-badges', '.pp-stats', '#trophyCard', '#storyCard'].forEach(function (q) { var n = $(q); if (n) panels.trophies.appendChild(n); });
    }, 0);
    function showSection(id, focus) {
      SECTIONS.forEach(function (s) {
        var on = s.id === id;
        panels[s.id].hidden = !on;
        var a = nav.querySelector('[data-section="' + s.id + '"]');
        if (on) {
          a.setAttribute('aria-current', 'page');
          // phones: slide the tab row so the chosen tab is fully in view
          var l = a.offsetLeft - nav.offsetLeft, r = l + a.offsetWidth;
          if (l < nav.scrollLeft + 16) nav.scrollLeft = Math.max(0, l - 24);
          else if (r > nav.scrollLeft + nav.clientWidth - 40) nav.scrollLeft = r - nav.clientWidth + 48;
        } else a.removeAttribute('aria-current');
      });
      document.title = t(SECTIONS.filter(function (s) { return s.id === id; })[0].key) + ' | Obsidian Cup';
      if (focus) panels[id].focus({ preventScroll: true });
    }
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').slice(1); h = ALIAS[h] || h;
      if (panels[h]) { showSection(h, true); window.scrollTo(0, Math.max(0, app.getBoundingClientRect().top + window.scrollY - 80)); }
      else if (h) {   // a link to something inside a section, e.g. #x-contact
        var target = document.getElementById(h), p = target && target.closest('.acctx-panel');
        if (p) { showSection(p.dataset.panel, false); target.scrollIntoView({ block: 'start' }); }
      }
    });
    showSection(current(), false);

    // logging out forgets the initial shown in the menu bar
    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-action="signout"]')) { try { localStorage.removeItem('oc_initial'); localStorage.removeItem('oc_avatar'); } catch (x) { /* private mode */ } }
    }, true);

    // "Finish my profile" and the checklist lead into Profile first
    document.addEventListener('click', function (e) {
      if (e.target.closest('#unfinishedGo')) { history.replaceState(null, '', '#profile'); showSection('profile', false); }
    }, true);

    // settings buttons use the site's own controls
    panels.settings.addEventListener('click', function (e) {
      var l = e.target.closest('[data-acctx-lang]');
      if (l) { var b = document.querySelector('.lang-btn[data-lang="' + l.dataset.acctxLang + '"]'); if (b) b.click(); }
      if (e.target.closest('[data-acctx-signout]')) { try { localStorage.removeItem('oc_initial'); localStorage.removeItem('oc_avatar'); } catch (x) { /* private mode */ } var s = app.querySelector('[data-action="signout"]'); if (s) s.click(); }
    });

    // ---------- menu bar: the player's initial instead of "Account" ----------
    // The profile picture is kept as a tiny 96 x 96 copy on this device only (about 4 KB), so
    // public pages can show it without loading the login library. Nothing new is sent anywhere.
    function saveAvatar() {
      var img = $('#pcImg');
      try {
        if (!img || img.hidden || !img.src || !img.complete || !img.naturalWidth) { localStorage.removeItem('oc_avatar'); return; }
        var c = document.createElement('canvas'); c.width = c.height = 96;
        var s = Math.min(img.naturalWidth, img.naturalHeight);
        c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 96, 96);
        var data = c.toDataURL('image/webp', 0.8);
        if (data.indexOf('data:image/webp') !== 0) data = c.toDataURL('image/jpeg', 0.8);
        if (localStorage.getItem('oc_avatar') !== data) { localStorage.setItem('oc_avatar', data); if (typeof ocHeaderInitial === 'function') ocHeaderInitial(); }
      } catch (e) { /* private mode or a picture that cannot be read: the letter stays */ }
    }
    var pc = $('#pcImg');
    if (pc) {
      pc.addEventListener('load', saveAvatar);
      new MutationObserver(saveAvatar).observe(pc, { attributes: true, attributeFilter: ['hidden', 'src'] });
    }
    function initialBadge() {
      var letter = ($('#pcInitials') && $('#pcInitials').textContent.trim().charAt(0)) || '';
      if (!letter || app.hidden) return false;
      try { localStorage.setItem('oc_initial', letter.toUpperCase()); } catch (e) { /* private mode */ }
      saveAvatar();
      if (typeof ocHeaderInitial === 'function') ocHeaderInitial();
      return true;
    }
    var tries = 0, timer = setInterval(function () { if (initialBadge() || ++tries > 40) clearInterval(timer); }, 250);

    // ---------- line art on the player card, by sport ----------
    var art = $('#playerCard .acctx-art');
    function pickArt() {
      if (!art) return;
      var vb = $('[data-sport-block="volleyball"]'), fb = $('[data-sport-block="football"]');
      var plays = { vb: vb && !vb.hidden, fb: fb && !fb.hidden };
      art.className = 'acctx-art ' + (plays.vb && plays.fb ? 'acctx-art-both' : plays.fb ? 'acctx-art-fb' : 'acctx-art-vb');
    }
    pickArt();
    document.querySelectorAll('[data-sport-block]').forEach(function (b) {
      new MutationObserver(pickArt).observe(b, { attributes: true, attributeFilter: ['hidden'] });
    });
  });
})();
