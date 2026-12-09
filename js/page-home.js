// Home page: sport tabs (Volleyball / Futsal) and account-only sections.
(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    if (typeof SITE_CONFIG !== 'undefined' && !SITE_CONFIG.accountsEnabled) {   // a const is not on window
      document.querySelectorAll('[data-needs-accounts]').forEach(el => { el.hidden = true; });
    }

    // "Were you there?" photo wall: each column holds its photos twice, so the
    // slow upward drift (css/brand.css) can loop without a jump.
    document.querySelectorAll('.br-wall-track').forEach(t => { t.innerHTML += t.innerHTML; });
    // the wall only moves while it is on screen (saves phones a lot of work)
    const wall = document.querySelector('.br-wall');
    if (wall && 'IntersectionObserver' in window) {
      new IntersectionObserver(en => wall.classList.toggle('is-visible', en[0].isIntersecting), { rootMargin: '100px' }).observe(wall);
    } else if (wall) { wall.classList.add('is-visible'); }

    const list = document.querySelector('.g-tabs');
    if (!list) return;
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
    const bar = list.querySelector('.g-tabbar');
    const place = (tab) => {   // the underline slides under the chosen tab
      bar.style.width = tab.offsetWidth + 'px';
      bar.style.transform = 'translateX(' + tab.offsetLeft + 'px)';
    };
    const select = (tab, focus) => {
      tabs.forEach(t => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      place(tab);
      if (focus) tab.focus();
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', (e) => {   // arrow keys move between tabs
        let j = null;
        if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
        if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') j = 0;
        if (e.key === 'End') j = tabs.length - 1;
        if (j !== null) { e.preventDefault(); select(tabs[j], true); }
      });
    });
    const current = () => tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs[0];
    place(current());
    // Text width changes with the language and the fonts loading.
    document.addEventListener('oc:site-language', () => place(current()));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => place(current()));
    window.addEventListener('resize', () => place(current()));
  });
})();

// "Hi, <first name>" strip at the top of the opening screen for a player logged in on this device
// (roadmap week 1, Dec 2026): their photo, their team or "no team yet", and the one next step.
// It is drawn at once from what this device remembers (js/components.js, "oc_me"), so the page
// does not jump, and filled in again when fresher details arrive. Logged out: nothing.
(function () {
  'use strict';
  const W = {
    en: {
      hi: 'Hi, {n}', hiNoName: 'Hi there', open: 'Open my account', teamLine: 'Team {t}, {e}',
      noTeam: 'No team yet. You can start or join one when Season 5 registration opens.',
      st: { forming: 'getting ready', submitted: 'waiting for the organisers', confirmed: 'confirmed', waitlist: 'on the waiting list' },
      requested: 'waiting for the captain to accept you',
      stepProfile: 'Finish your profile', stepPhoto: 'Add your photo', stepId: 'Check your ID',
      idWaiting: 'ID sent, the organisers are checking it.', label: 'Your account'
    },
    bn: {
      hi: 'হাই, {n}', hiNoName: 'হাই', open: 'অ্যাকাউন্ট দেখুন', teamLine: 'দল {t}, {e}',
      noTeam: 'এখনো কোনো দলে নেই। ৫ম আসরের নিবন্ধন শুরু হলে দল খুলতে বা যোগ দিতে পারবেন।',
      st: { forming: 'প্রস্তুত হচ্ছে', submitted: 'আয়োজকদের অপেক্ষায়', confirmed: 'নিশ্চিত', waitlist: 'অপেক্ষমাণ তালিকায়' },
      requested: 'অধিনায়কের অনুমতির অপেক্ষায়',
      stepProfile: 'প্রোফাইল সম্পূর্ণ করুন', stepPhoto: 'আপনার ছবি যোগ করুন', stepId: 'আইডি যাচাই করুন',
      idWaiting: 'আইডি পাঠানো হয়েছে, আয়োজকেরা যাচাই করছেন।', label: 'আপনার অ্যাকাউন্ট'
    }
  };
  const ACC = '/pages/account.html';
  function ocSavedInitial() { try { return (localStorage.getItem('oc_initial') || '').trim().charAt(0); } catch (e) { return ''; } }
  function fill(str, o) { return str.replace(/\{(\w)\}/g, (m, k) => o[k] || ''); }
  function nextStep(me, w) {
    if (!me) return null;
    if (!me.name || !me.hasDob) return [w.stepProfile, ACC + '#profile'];
    if (!me.v && !me.under13) return [w.stepPhoto, ACC + '#profile'];
    if (!me.checked && !me.idSent) return [w.stepId, ACC + '#idCard'];
    return null;
  }
  function render() {
    const col = document.querySelector('.g-hero2-grid > div');
    let box = document.getElementById('ocHi');
    if (typeof ocSignedIn !== 'function' || !ocSignedIn() || !col || typeof SITE_CONFIG === 'undefined' || !SITE_CONFIG.accountsEnabled) {
      if (box) box.remove();
      document.documentElement.classList.remove('oc-has-hi', 'oc-signed');
      return;
    }
    const lang = ocLangNow(), w = W[lang], me = ocMe();
    const first = ocFirstName(me);
    if (!box) {
      box = document.createElement('section');
      box.id = 'ocHi'; box.className = 'oc-hi';
      col.insertBefore(box, col.firstChild);
    }
    box.setAttribute('aria-label', w.label);
    box.lang = lang;
    let meta = '';
    if (me && me.team) {
      const t = me.team;
      meta = fill(w.teamLine, { t: t.name, e: t.event }) + ' · ' + (t.mine === 'requested' ? w.requested : (w.st[t.status] || ''));
    } else if (me && me.idSent && !me.checked) meta = w.idWaiting;
    else meta = w.noTeam;
    const step = nextStep(me, w);
    const esc = (x) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const face = me && me.photo && /^data:image\/(webp|jpeg|png);base64,/.test(me.photo)
      ? '<img src="' + me.photo + '" alt="" width="56" height="56" />'
      : '<span aria-hidden="true">' + esc((first.charAt(0) || ocSavedInitial()).toUpperCase()) + '</span>';
    box.innerHTML =
      '<span class="oc-hi-face">' + face + '</span>' +
      '<div class="oc-hi-body"><p class="oc-hi-name">' + esc(first ? fill(w.hi, { n: first }) : w.hiNoName) + '</p>' +
      '<p class="oc-hi-meta">' + esc(meta) + '</p>' +
      '<p class="oc-hi-links">' + (step ? '<a class="g-link oc-hi-step" href="' + step[1] + '">' + esc(step[0]) + '</a>' : '') +
      '<a class="g-link" href="' + ACC + '">' + esc(w.open) + '</a></p></div>';
    // the strip carries "Open my account", so the button under the headline steps aside
    document.documentElement.classList.add('oc-has-hi');
  }
  render();   // runs while the page is still being drawn: no jump
  document.addEventListener('oc:me', render);
  document.addEventListener('oc:site-language', render);
  window.addEventListener('storage', (e) => { if (!e.key || /-auth-token$/.test(e.key)) render(); });
})();
