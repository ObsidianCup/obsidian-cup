// Visitor counting with Google Analytics, only after the visitor says yes.
// OFF unless SITE_CONFIG.analyticsEnabled is true (js/config.js). While it is off nothing below runs.
//
// How it works when it is on:
// - Until someone presses Allow, nothing is loaded from Google and no cookie is set.
// - The answer (yes or no) stays in the visitor's own browser for 6 months, then the question comes back.
//   "Cookie choice" at the bottom of the page opens it again; No also removes Google's cookies.
// - Never for logged-in players (many are under 18), never on account, organiser or legal pages, and never
//   when the browser itself says no (Do Not Track, Global Privacy Control).
// - Google gets the page address without anything after the "?", except the campaign tags (utm_...).
// The Privacy Notice (version 1.6 on) describes exactly this: change both together.
(function () {
  var KEY = 'oc_count', MONTHS_6 = 182 * 864e5, FAR = 'Thu, 01 Jan 1970 00:00:00 GMT';
  var on = false, box = null, opener = null;

  function id() { return SITE_CONFIG.analyticsId; }
  function answer() {   // 'yes', 'no' or '' (not asked, or asked more than 6 months ago)
    try {
      var p = (localStorage.getItem(KEY) || '').split(':'), age = Date.now() - Number(p[1]);
      return (p[0] === 'yes' || p[0] === 'no') && age >= 0 && age < MONTHS_6 ? p[0] : '';
    } catch (e) { return ''; }
  }
  function save(a) { try { localStorage.setItem(KEY, a + ':' + Date.now()); return true; } catch (e) { return false; } }

  function cleanUrl(href) {
    try {
      var u = new URL(href), keep = new URLSearchParams();
      if (u.origin !== location.origin) return u.origin + '/';
      u.searchParams.forEach(function (v, k) { if (/^utm_[a-z_]+$/.test(k)) keep.append(k, v); });
      var q = keep.toString();
      return u.origin + u.pathname + (q ? '?' + q : '');
    } catch (e) { return ''; }
  }

  function start() {
    window['ga-disable-' + id()] = false;
    if (on) { gtag('consent', 'update', { analytics_storage: 'granted' }); return; }
    on = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    gtag('js', new Date());
    gtag('config', id(), {
      page_location: cleanUrl(location.href), page_referrer: document.referrer ? cleanUrl(document.referrer) : '',
      allow_google_signals: false, allow_ad_personalization_signals: false,
      cookie_domain: 'none', cookie_expires: MONTHS_6 / 1000, cookie_update: false, cookie_flags: 'SameSite=Lax;Secure',
    });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id());
    document.head.appendChild(s);
  }

  function stop() {
    window['ga-disable-' + id()] = true;
    if (on) gtag('consent', 'update', { analytics_storage: 'denied' });
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!/^_ga(_|$)/.test(name)) return;
      ['', '; domain=' + location.hostname, '; domain=.' + location.hostname].forEach(function (d) {
        document.cookie = name + '=; expires=' + FAR + '; path=/' + d;
      });
    });
  }

  function mayCount() {
    return !/\/(account|admin|legal)(\.html)?$/.test(location.pathname) && !(typeof ocSignedIn === 'function' && ocSignedIn());
  }

  function close() {
    if (!box) return;
    box.remove(); box = null;
    if (opener) opener.focus();
    opener = null;
  }
  function choose(a) {
    save(a);
    if (a === 'no') stop(); else if (mayCount()) start();
    close();
  }
  function ask(from) {
    if (box) { box.focus(); return; }
    opener = from || null;
    box = document.createElement('section');
    box.className = 'g-cookies';
    box.tabIndex = -1;
    box.setAttribute('aria-labelledby', 'gCookiesTitle');
    box.innerHTML =
      '<div class="g-cookies-words"><p class="g-cookies-title" id="gCookiesTitle" data-key="cookiesTitle">May we count your visit?</p>' +
      '<p class="g-cookies-text"><span data-key="cookiesText">Google Analytics uses cookies to show us which pages people read. No ads, and never your name. Under 18? Ask a parent first.</span> ' +
      '<a href="/pages/legal.html?doc=privacy" data-key="cookiesMore">Privacy Notice</a></p></div>' +
      '<div class="g-cookies-row"><button type="button" class="g-btn g-btn-second" data-cookies="no" data-key="cookiesNo">No thanks</button>' +
      '<button type="button" class="g-btn g-btn-second" data-cookies="yes" data-key="cookiesYes">Allow</button></div>';
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cookies]');
      if (b) choose(b.getAttribute('data-cookies'));
    });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && opener) close(); });   // opened by hand: Esc keeps the earlier answer
    var header = document.querySelector('.g-header');   // right after the menu bar, so the keyboard reaches it early
    if (header) header.after(box); else document.body.appendChild(box);
    words();
    if (from) box.focus();
  }
  function words() { if (typeof setLanguage === 'function') setLanguage(document.documentElement.lang === 'bn' ? 'bn' : 'en'); }

  function footerLink() {
    var privacy = document.querySelector('.g-footer [data-key="footerPrivacy"]');
    if (!privacy) return;
    var li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.className = 'g-footer-btn'; b.textContent = 'Cookie choice';
    b.setAttribute('data-key', 'footerCookies');
    b.addEventListener('click', function () { ask(b); });
    li.appendChild(b);
    privacy.closest('ul').appendChild(li);
    words();
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (typeof SITE_CONFIG === 'undefined' || !SITE_CONFIG.analyticsEnabled || !SITE_CONFIG.analyticsId) return;
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') { stop(); return; }   // the visitor's browser says no
    footerLink();
    var a = answer();
    if (a !== 'yes') stop();   // no answer, an old answer or No: nothing of Google's stays behind
    if (!mayCount()) return;
    if (a === 'yes') start();
    else if (!a) ask();
  });
})();
