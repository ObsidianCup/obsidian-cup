// Player card extras (owner, 30 Nov 2026), runs after js/account-player.js:
// * holographic card: tilts and shines under the pointer or a finger
//   (nothing moves by itself; off under reduced motion);
// * full-screen ID card: tap the card on a phone, or "Show my ID card";
// * more badges from approved seasons (OG, veteran, founding player).
(function () {
  'use strict';
  function $(q, r) { return (r || document).querySelector(q); }
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.addEventListener('DOMContentLoaded', function () {
    var card = $('#playerCard');
    if (!card) return;
    card.classList.add('holo');
    var shine = document.createElement('span'); shine.className = 'holo-shine'; shine.setAttribute('aria-hidden', 'true');
    card.appendChild(shine);
    var edition = document.createElement('span'); edition.className = 'holo-edition';
    card.appendChild(edition);
    function showEdition() { var e = card.dataset.edition; edition.textContent = e && typeof t === 'function' ? t(e === 'gold' ? 'edGold' : 'edSilver') : ''; }
    document.addEventListener('oc:story', showEdition);
    document.addEventListener('oc:language', showEdition);

    // ---- tilt and shine ----
    var raf = 0, pending = null;
    function apply() {
      raf = 0; if (!pending) return;
      var r = card.getBoundingClientRect();
      var x = Math.min(1, Math.max(0, (pending.x - r.left) / r.width));
      var y = Math.min(1, Math.max(0, (pending.y - r.top) / r.height));
      card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      card.style.setProperty('--rx', ((0.5 - y) * 10).toFixed(2) + 'deg');
      card.style.setProperty('--ry', ((x - 0.5) * 12).toFixed(2) + 'deg');
      card.style.setProperty('--hue', Math.round(x * 140 + y * 80) + 'deg');
    }
    function move(e) {
      if (still || e.target.closest('button, a, label, input, select')) return;
      pending = { x: e.clientX, y: e.clientY };
      card.classList.add('is-tilting');
      if (!raf) raf = requestAnimationFrame(apply);
    }
    function leave() { card.classList.remove('is-tilting'); ['--rx', '--ry'].forEach(function (k) { card.style.setProperty(k, '0deg'); }); }
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerleave', leave);
    card.addEventListener('pointercancel', leave);
    card.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') leave(); });

    // ---- full-screen ID card ----
    var ov = $('#idOverlay'), lastFocus = null;
    var open = document.createElement('button');
    open.type = 'button'; open.className = 'acct-btn acct-btn-small idc-open'; open.setAttribute('data-t', 'idcOpen');
    open.textContent = (typeof t === 'function') ? t('idcOpen') : 'Show my ID card';
    var facts = card.querySelector('.acct-pc-facts');
    if (facts) facts.insertAdjacentElement('afterend', open);
    function txt(id) { var n = $(id); return n ? n.textContent.trim() : ''; }
    function fill() {
      $('#idcName').textContent = txt('#pcName');
      $('#idcCode').textContent = txt('#pcCode');
      $('#idcInit').textContent = txt('#pcInitials');
      var src = $('#pcImg'), img = $('#idcImg');
      img.hidden = !src || src.hidden || !src.src; if (!img.hidden) img.src = src.src;
      $('#idcDob').textContent = txt('#pcDob');
      var dob = (window.ocProfileDob || '');
      var age = typeof ocAge === 'function' && dob ? ocAge(dob) : null;
      $('#idcAge').textContent = age == null ? '—' : String(age);
      $('#idcLevel').textContent = card.dataset.level || '—';
      var idb = $('#pcId'); $('#idcId').innerHTML = idb ? idb.outerHTML.replace(' id="pcId"', '') : '';
      var team = $('#pcTeams strong'); $('#idcTeam').textContent = team ? team.textContent : '';
      $('#idcCard').dataset.edition = card.dataset.edition || '';
      $('#idcCard').classList.toggle('is-live', card.classList.contains('is-live'));
      $('#idcCard').style.setProperty('--live', getComputedStyle(card).getPropertyValue('--live') || '#d7e9ec');
    }
    function show() {
      fill(); lastFocus = document.activeElement;
      ov.hidden = false; document.documentElement.classList.add('idc-on');
      $('#idcClose').focus();
    }
    function hide() {
      ov.hidden = true; document.documentElement.classList.remove('idc-on');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    open.addEventListener('click', show);
    // phones: tapping the card itself opens the ID card
    card.addEventListener('click', function (e) {
      if (!window.matchMedia('(max-width: 600px)').matches) return;
      if (e.target.closest('button, a, label, input, select')) return;
      show();
    });
    $('#idcClose').addEventListener('click', hide);
    ov.addEventListener('click', function (e) { if (e.target === ov) hide(); });
    document.addEventListener('keydown', function (e) {
      if (ov.hidden) return;
      if (e.key === 'Escape') hide();
      if (e.key === 'Tab') { e.preventDefault(); $('#idcClose').focus(); }   // only one control inside
    });
    // the ID card tilts too
    var big = $('#idcCard');
    big.addEventListener('pointermove', function (e) {
      if (still) return;
      var r = big.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      big.style.setProperty('--mx', (x * 100) + '%'); big.style.setProperty('--my', (y * 100) + '%');
      big.style.setProperty('--rx', ((0.5 - y) * 8) + 'deg'); big.style.setProperty('--ry', ((x - 0.5) * 10) + 'deg');
      big.style.setProperty('--hue', Math.round(x * 140 + y * 80) + 'deg');
    });

    // ---- more badges, from approved seasons only ----
    var EXTRA = [
      { id: 'og', name: 'ppBOg', how: 'ppBOgHow', icon: '<path d="M12 2l2.6 6.2L21 9l-5 4.4L17.5 20 12 16.7 6.5 20 8 13.4 3 9l6.4-.8z"/>', earned: function () { return card.dataset.og === '1'; } },
      { id: 'veteran', name: 'ppBVeteran', how: 'ppBVeteranHow', icon: '<path d="M6 3h12v6l-6 4-6-4z"/><path d="M6 13l6 4 6-4M6 17l6 4 6-4"/>', earned: function () { return Number(card.dataset.seasons || 0) >= 2; } },
      { id: 'founding', name: 'ppBFounding', how: 'ppBFoundingHow', icon: '<path d="M4 20h16M6 20V10l6-6 6 6v10"/><path d="M10 20v-5h4v5"/>', earned: function () { return !!txt('#pcCode') && !(window.SITE_CONFIG && SITE_CONFIG.registrationOpen); } }
    ];
    function badges() {
      var list = $('.pp-badge-list'); if (!list) return;
      EXTRA.forEach(function (b) {
        var li = list.querySelector('[data-badge="' + b.id + '"]');
        if (!li) {
          li = document.createElement('li'); li.className = 'pp-badge'; li.dataset.badge = b.id;
          li.innerHTML = '<span class="pp-badge-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + b.icon + '</svg></span>' +
            '<span class="pp-badge-name" data-t="' + b.name + '"></span><span class="pp-badge-how" data-t="' + b.how + '"></span><span class="pp-badge-lock" data-t="ppLocked"></span>';
          list.appendChild(li);
          if (typeof ocApplyText === 'function') ocApplyText(li);
        }
        li.classList.toggle('is-earned', b.earned());
      });
    }
    document.addEventListener('oc:story', badges);
    setTimeout(badges, 0);
  });
})();
