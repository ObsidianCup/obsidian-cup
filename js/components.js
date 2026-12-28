/* ============================================
   OBSIDIAN CUP — Shared Components
   Navbar + Footer + Modal injected into every page
   ============================================ */

function getNavPath(file) {
  // Root-relative links work from any page, including the 404 page at any URL
  return file === 'index.html' ? '/' : `/${file}`;
}

function injectNav() {
  const nav = document.createElement('header');
  nav.setAttribute('role', 'banner');
  nav.className = 'navbar';
  const p = (f) => getNavPath(f);
  const a = (f) => getNavPath(f);

  nav.innerHTML = `
    <a href="${p('index.html')}" class="nav-logo" aria-label="Obsidian Cup Home">
      <img src="${a('assets/logo-oc.svg')}" alt="Obsidian Cup logo" class="nav-logo-img" width="45" height="32" loading="lazy" />
      <span class="nav-logo-text">Obsidian Cup</span>
    </a>
    <nav role="navigation" aria-label="Main navigation">
      <ul class="nav-links">
        <li><a href="${p('index.html')}" data-key="navHome">Home</a></li>
        <li><a href="${p('pages/futsal.html')}" data-key="navFutsal">Futsal</a></li>
        <li><a href="${p('pages/volleyball.html')}" data-key="navVolleyball">Volleyball</a></li>
        <li><a href="${p('pages/tournaments.html')}" data-key="navTournaments">Tournaments</a></li>
        <li><a href="${p('pages/about.html')}" data-key="navAbout">About</a></li>
        <li><a href="${p('pages/faq.html')}" data-key="navFaq">FAQ</a></li>
        ${SITE_CONFIG.tournamentActive ? `<li><a href="${p('pages/fixtures.html')}" data-key="navFixtures">Fixtures</a></li>` : ''}
        ${SITE_CONFIG.registrationOpen ? `<li><a href="${p('pages/register.html')}" class="nav-register-btn" data-key="navRegister">Register</a></li>` : ''}
        ${SITE_CONFIG.rulesVisible ? `<li><a href="${p('pages/rules.html')}">Rules</a></li>` : ''}
        ${SITE_CONFIG.accountsEnabled ? `<li><a href="${p('pages/account.html')}" data-key="${ocAccountWords(ocSignedIn()).long}">${ocAccountWords(ocSignedIn()).longText}</a></li>` : ''}
      </ul>
    </nav>
    <div class="lang-toggle" role="group" aria-label="Language toggle">
      <button class="lang-btn" data-lang="en" aria-label="Switch to English">EN</button>
      <span class="lang-sep">|</span>
      <button class="lang-btn" data-lang="bn" aria-label="বাংলায় দেখুন">বাংলা</button>
    </div>
    <button class="hamburger" aria-label="Open menu" aria-expanded="false" aria-controls="mobileMenu">
      <span></span><span></span><span></span>
    </button>
  `;

  document.body.insertBefore(nav, document.body.firstChild);

  // Mobile menu
  const mobile = document.createElement('div');
  mobile.className = 'mobile-menu';
  mobile.id = 'mobileMenu';
  mobile.setAttribute('role', 'dialog');
  mobile.setAttribute('aria-label', 'Mobile navigation');
  mobile.innerHTML = `
    <button class="mobile-close" aria-label="Close menu">×</button>
    <img src="${a('assets/logo-oc.svg')}" alt="Obsidian Cup" class="mobile-logo" width="84" height="60" loading="lazy" />
    <a href="${p('index.html')}" data-key="navHome">Home</a>
    <a href="${p('pages/futsal.html')}" data-key="navFutsal">Futsal</a>
    <a href="${p('pages/volleyball.html')}" data-key="navVolleyball">Volleyball</a>
    <a href="${p('pages/tournaments.html')}" data-key="navTournaments">Tournaments</a>
    <a href="${p('pages/about.html')}" data-key="navAbout">About</a>
    <a href="${p('pages/faq.html')}" data-key="navFaq">FAQ</a>
    ${SITE_CONFIG.tournamentActive ? `<a href="${p('pages/fixtures.html')}">Fixtures</a>` : ''}
    ${SITE_CONFIG.registrationOpen ? `<a href="${p('pages/register.html')}" data-key="navRegister">Register</a>` : ''}
    ${SITE_CONFIG.rulesVisible ? `<a href="${p('pages/rules.html')}">Rules</a>` : ''}
    ${SITE_CONFIG.accountsEnabled ? `<a href="${p('pages/account.html')}" data-key="${ocAccountWords(ocSignedIn()).long}">${ocAccountWords(ocSignedIn()).longText}</a>` : ''}
    <div class="lang-toggle lang-toggle-mobile" role="group" aria-label="Language toggle">
      <button class="lang-btn" data-lang="en" aria-label="Switch to English">EN</button>
      <span class="lang-sep">|</span>
      <button class="lang-btn" data-lang="bn" aria-label="বাংলায় দেখুন">বাংলা</button>
    </div>
  `;
  document.body.appendChild(mobile);
}

function injectFooter() {
  const p = (f) => getNavPath(f);
  const a = (f) => getNavPath(f);
  const footer = document.createElement('footer');
  footer.setAttribute('role', 'contentinfo');
  footer.innerHTML = `
    <img src="${a('assets/logo-oc.svg')}" alt="Obsidian Cup" class="footer-logo-img" width="70" height="50" loading="lazy" />
    <div class="footer-logo">Obsidian Cup</div>
    <p class="footer-tagline" data-key="footerTagline">Carved by Legacy · Crowned in Obsidian</p>
    <div class="divider"><div class="divider-diamond"></div></div>
    <nav class="footer-links" aria-label="Footer navigation">
      <a href="${p('pages/futsal.html')}" data-key="navFutsal">Futsal</a>
      <a href="${p('pages/volleyball.html')}" data-key="navVolleyball">Volleyball</a>
      <a href="${p('pages/tournaments.html')}" data-key="navTournaments">Tournaments</a>
      <a href="${p('pages/about.html')}" data-key="navAbout">About</a>
      <a href="${p('pages/faq.html')}" data-key="navFaq">FAQ</a>
      <a href="${p('pages/experiences.html')}">Experiences</a>
      <a href="${SITE_CONFIG.instagramVolleyballUrl}" target="_blank" rel="noopener">Volleyball Instagram</a>
      <a href="${SITE_CONFIG.instagramFutsalUrl}" target="_blank" rel="noopener">Futsal Instagram</a>
      <a href="https://www.facebook.com/share/1Cb8jWH5Gy/" target="_blank" rel="noopener" aria-label="Obsidian Cup on Facebook">Facebook</a>
      <a href="${p('pages/about.html')}#contact">Contact</a>
      ${SITE_CONFIG.accountsEnabled ? `<a href="${p('pages/legal.html')}?doc=privacy">Privacy</a><a href="${p('pages/legal.html')}?doc=terms">Terms</a>` : ''}
    </nav>
    <p class="footer-copy">© ${new Date().getFullYear()} Obsidian Cup. All Rights Reserved.</p>
  `;
  document.body.appendChild(footer);
}

function injectBackToTop() {
  const btn = document.createElement('button');
  btn.className = 'back-to-top';
  btn.innerHTML = '↑';
  btn.setAttribute('aria-label', 'Back to top');
  document.body.appendChild(btn);
}

/* ---------- "Obsidian Glass" pages (body.theme-glass) ---------- */
function glassLinks() {
  const p = (f) => getNavPath(f);
  const links = [
    ['pages/volleyball.html', 'navVolleyball', 'Volleyball'],
    ['pages/futsal.html', 'navFutsal', 'Futsal'],
    ['pages/tournaments.html', 'navSeasons', 'Past seasons'],
    ['pages/about.html', 'navAbout', 'About'],
    ['pages/faq.html', 'navQuestions', 'Questions'],
  ];
  if (SITE_CONFIG.registrationOpen) links.push(['pages/register.html', 'navRegister', 'Register']);
  if (SITE_CONFIG.tournamentActive) links.push(['pages/fixtures.html', 'navFixtures', 'Fixtures']);
  if (SITE_CONFIG.rulesVisible) links.push(['pages/rules.html', 'navRules', 'Rules']);
  const here = location.pathname.replace(/\/$/, '/index.html');
  return links.map(([f, key, label]) =>
    `<li><a href="${p(f)}" data-key="${key}"${here.endsWith(f) ? ' aria-current="page"' : ''}>${label}</a></li>`).join('');
}

// Is someone logged in on this device? The public pages do not load the
// login library, so read what it keeps in the browser: a saved session with a
// refresh token means the account page will open logged in. Nothing is sent
// anywhere; this only changes the words on the menu button.
// The phone's Back button closes what is open on top of the page (the menu, the ID card)
// instead of leaving the page. Opening adds one step to the history; closing takes it away.
let ocLayer = null;
function ocLayerOpened(close) {
  if (ocLayer) return;
  ocLayer = close;
  history.pushState({ ocLayer: 1 }, '');
}
function ocLayerClosed() {
  if (!ocLayer) return;
  ocLayer = null;
  if (history.state && history.state.ocLayer) history.back();
}
function ocLayerForget() {   // true when a history step is there to be replaced
  const had = !!(ocLayer && history.state && history.state.ocLayer);
  ocLayer = null;
  return had;
}
window.addEventListener('popstate', () => { const close = ocLayer; if (close && !(history.state && history.state.ocLayer)) { ocLayer = null; close(); } });

// Logged in on this device: the menu bar shows the player's initial in a circle
// instead of "My account". The account page saves just that one letter.
function ocHeaderInitial() {
  const btn = document.querySelector('.g-header .g-login');
  if (!btn || !ocSignedIn()) return;
  let letter = '';
  try { letter = (localStorage.getItem('oc_initial') || '').trim().charAt(0); } catch (e) { /* private mode */ }
  if (!letter) return;
  const long = btn.querySelector('.g-login-long');
  btn.setAttribute('aria-label', long ? long.textContent : 'My account');
  btn.title = btn.getAttribute('aria-label');
  btn.classList.add('g-initial');
  let pic = '';
  try { pic = localStorage.getItem('oc_avatar') || ''; } catch (e) { /* private mode */ }
  btn.classList.toggle('has-photo', /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(pic));
  btn.innerHTML = btn.classList.contains('has-photo')
    ? '<img src="' + pic + '" alt="" width="44" height="44" />'
    : '<span aria-hidden="true">' + letter.replace(/[<>&"]/g, '') + '</span>';
}

function ocSignedIn() {
  try {
    if (!SITE_CONFIG.supabaseUrl) return false;
    const key = 'sb-' + new URL(SITE_CONFIG.supabaseUrl).hostname.split('.')[0] + '-auth-token';
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    return !!(saved && (saved.refresh_token || (saved.currentSession && saved.currentSession.refresh_token)));
  } catch (e) { return false; }
}

function ocAccountWords(signedIn) {
  return signedIn
    ? { long: 'navMyAccount', longText: 'My account', short: 'navMyAccountShort', shortText: 'Account' }
    : { long: 'navAccount', longText: 'Log in or sign up', short: 'navAccountShort', shortText: 'Log in' };
}

function injectGlassChrome() {
  const p = (f) => getNavPath(f);
  const lang = `<div class="g-lang lang-toggle" role="group" aria-label="Language">
      <button type="button" class="lang-btn" data-lang="en">English</button>
      <button type="button" class="lang-btn" data-lang="bn" lang="bn">বাংলা</button>
    </div>`;
  const w = ocAccountWords(ocSignedIn());
  const login = SITE_CONFIG.accountsEnabled
    ? `<a class="g-btn g-btn-second g-btn-small g-login" href="${p('pages/account.html')}"><span class="g-login-long" data-key="${w.long}">${w.longText}</span><span class="g-login-short" data-key="${w.short}">${w.shortText}</span></a>` : '';

  const header = document.createElement('header');
  header.className = 'g-header';
  header.innerHTML = `
    <a class="g-skip" href="#main">Skip to content</a>
    <div class="g-wrap g-header-inner">
      <a class="g-brand" href="${p('index.html')}" aria-label="Obsidian Cup home">
        <img src="${p('assets/logo-oc.svg')}" alt="" width="42" height="30" />
        <span>Obsidian Cup</span>
      </a>
      <nav class="g-nav" aria-label="Main"><ul>${glassLinks()}</ul></nav>
      <div class="g-tools">
        ${lang}
        ${login}
        <span class="g-tipwrap g-menu-wrap">
          <button type="button" class="g-menu-btn" aria-label="Open menu" aria-describedby="gTipMenu" aria-expanded="false" aria-controls="gMenu">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7h14M3 13h14"/></svg>
          </button>
          <span class="g-tip" role="tooltip" id="gTipMenu" data-key="navOpenMenu">Open menu</span>
        </span>
      </div>
    </div>`;
  document.body.insertBefore(header, document.body.firstChild);
  ocHeaderInitial();

  // Phone menu: slides in from the right over a dimmed page. Escape, the close
  // button or tapping outside closes it; focus stays inside while it is open.
  const scrim = document.createElement('div');
  scrim.className = 'g-scrim';
  scrim.setAttribute('data-open', 'false');
  scrim.setAttribute('aria-hidden', 'true');
  const menu = document.createElement('div');
  menu.className = 'g-menu';
  menu.id = 'gMenu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-modal', 'true');
  menu.setAttribute('aria-label', 'Menu');
  menu.setAttribute('data-open', 'false');
  menu.tabIndex = -1;
  menu.innerHTML = `
    <div class="g-menu-head">
      <span data-key="navMenu">Menu</span>
      <span class="g-tipwrap">
        <button type="button" class="g-menu-close" aria-label="Close menu" aria-describedby="gTipClose">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
        <span class="g-tip" role="tooltip" id="gTipClose"><span data-key="navCloseMenu">Close menu</span><kbd>Esc</kbd></span>
      </span>
    </div>
    <nav class="g-menu-acc" aria-label="My account"${ocSignedIn() ? '' : ' hidden'}><p data-key="navMyAccount">My account</p><ul>${[['team', 'navAccTeam', 'My team'], ['profile', 'navAccProfile', 'My profile'], ['trophies', 'navAccTrophies', 'Trophy room'], ['overview', 'navAccHome', 'Account home']]
      .map(([h, key, label]) => `<li><a href="${p('pages/account.html')}#${h}" data-key="${key}">${label}</a></li>`).join('')}</ul></nav>
    <nav aria-label="Main"><ul>${glassLinks()}</ul></nav>${lang}`;
  header.after(menu);
  menu.before(scrim);

  const btn = header.querySelector('.g-menu-btn');
  const isOpen = () => menu.getAttribute('data-open') === 'true';
  const setOpen = (open, returnFocus) => {
    menu.setAttribute('data-open', String(open));
    scrim.setAttribute('data-open', String(open));
    btn.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) ocLayerOpened(() => setOpen(false, true)); else ocLayerClosed();
    if (open) menu.focus();   // the panel itself, so the close button's tooltip does not pop up on phones
    else if (returnFocus) btn.focus();
  };
  btn.addEventListener('click', () => setOpen(true));
  menu.querySelector('.g-menu-close').addEventListener('click', () => setOpen(false, true));
  scrim.addEventListener('click', () => setOpen(false, true));
  document.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key === 'Escape') { setOpen(false, true); return; }
    if (e.key === 'Tab') {
      const items = [...menu.querySelectorAll('a[href], button')].filter(el => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === menu)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  menu.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    // An ordinary link takes the place of the open menu in the history, so Back returns to this page in one press.
    if (!a.target && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey && ocLayerForget()) { e.preventDefault(); location.replace(a.href); }
    setOpen(false, false);
  });
  // Leaving phone width with the menu open: close it.
  window.matchMedia('(min-width: 961px)').addEventListener('change', (m) => { if (m.matches && isOpen()) setOpen(false, false); });

  const year = new Date().getFullYear();
  const footer = document.createElement('footer');
  footer.className = 'g-footer';
  footer.innerHTML = `
    <div class="g-wrap">
      <div class="g-footer-top">
        <div class="g-footer-brand">
          <img src="${p('assets/logo-oc.svg')}" alt="Obsidian Cup" width="56" height="40" />
          <p class="g-meta" data-key="footerAbout">A stage for players from every corner of Bangladesh, at every level.</p>
        </div>
        <nav aria-label="Footer"><ul>
          <li><a href="${p('pages/volleyball.html')}" data-key="navVolleyball">Volleyball</a></li>
          <li><a href="${SITE_CONFIG.instagramVolleyballUrl}" target="_blank" rel="noopener" data-key="footerIgVolleyball">Volleyball Instagram</a></li>
          <li><a href="${p('pages/futsal.html')}" data-key="navFutsal">Futsal</a></li>
          <li><a href="${SITE_CONFIG.instagramFutsalUrl}" target="_blank" rel="noopener" data-key="footerIgFutsal">Futsal Instagram</a></li>
          <li><a href="${p('pages/tournaments.html')}" data-key="navSeasons">Past seasons</a></li>
          <li><a href="https://www.facebook.com/share/1Cb8jWH5Gy/" target="_blank" rel="noopener">Facebook</a></li>
          <li><a href="${p('pages/experiences.html')}" data-key="navExperiences">Player stories</a></li>
          <li><a href="mailto:${SITE_CONFIG.contactEmail}" data-key="footerEmail">Email us</a></li>
          <li><a href="${p('pages/register.html')}" data-key="footerReg">Team registration</a></li>
          <li><a href="${p('pages/rules.html')}" data-key="navRules">Rules</a></li>
          ${SITE_CONFIG.accountsEnabled ? `<li><a href="${p('pages/legal.html')}?doc=privacy" data-key="footerPrivacy">Privacy</a></li><li><a href="${p('pages/legal.html')}?doc=terms" data-key="footerTerms">Terms</a></li>` : ''}
        </ul></nav>
      </div>
      <div class="g-footer-bottom">
        <span>© ${year} Obsidian Cup, Bangladesh</span>
        <span data-key="footerTagline2">Carved by Legacy · Crowned in Obsidian</span>
      </div>
    </div>`;
  document.body.appendChild(footer);
}

// Menu, footer and language are put in place as soon as this script runs (it sits after <main> on
// every page), so the first paint already shows them and Bangla text: nothing jumps afterwards.
// The language pass runs once more when the page is ready, for parts other scripts add later.
// The menu words switch to the menu button whenever they do not fit on one line (longer Bangla words,
// an extra link such as Rules, mid-size screens). Measured, not guessed from the screen width.
function ocShowRegistration() {
  document.querySelectorAll('[data-reg]').forEach(el => { el.hidden = (el.dataset.reg === 'open') !== !!SITE_CONFIG.registrationOpen; });
}
function ocFitNav() {
  const header = document.querySelector('.g-header');
  const inner = header && header.querySelector('.g-header-inner');
  if (!inner || !header.querySelector('.g-nav')) return;
  header.classList.remove('is-compact');
  if (inner.scrollWidth > inner.clientWidth + 1) header.classList.add('is-compact');
}
window.addEventListener('resize', ocFitNav);
document.addEventListener('oc:site-language', () => requestAnimationFrame(ocFitNav));
if (document.fonts) {
  if (document.fonts.ready) document.fonts.ready.then(ocFitNav);
  if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', ocFitNav);   // a late Bangla font widens the words
}
window.addEventListener('load', ocFitNav);

let ocChromeDone = false;
function ocBootChrome() {
  if (!ocChromeDone && document.body) {
    ocChromeDone = true;
    if (document.body.classList.contains('theme-glass')) injectGlassChrome();
    else { injectNav(); injectFooter(); injectBackToTop(); }
  }
  ocShowRegistration();
  if (typeof initLanguage === 'function') initLanguage();
  ocFitNav();
}
if (document.readyState === 'loading' && document.querySelector('main')) ocBootChrome();
document.addEventListener('DOMContentLoaded', ocBootChrome);

// Log in or out in another tab (or on the account page): update the menu words.
function ocRefreshAccountWords() {
  const w = ocAccountWords(ocSignedIn());
  document.querySelectorAll('.g-menu-acc').forEach(el => { el.hidden = !ocSignedIn(); });
  document.querySelectorAll('[data-key="navAccount"],[data-key="navMyAccount"]:not(.g-menu-acc p)').forEach(el => { el.dataset.key = w.long; el.textContent = w.longText; });
  document.querySelectorAll('[data-key="navAccountShort"],[data-key="navMyAccountShort"]').forEach(el => { el.dataset.key = w.short; el.textContent = w.shortText; });
  if (typeof setLanguage === 'function') { try { setLanguage(localStorage.getItem('oc_lang') || 'en'); } catch (e) { /* language stays as it is */ } }
}
// Home: someone already logged in does not need "Create your player account".
document.addEventListener('DOMContentLoaded', () => {
  if (!ocSignedIn()) return;
  document.querySelectorAll('.g-hero2 a[href*="account.html"]').forEach(a => { a.textContent = 'Open my account'; });
});
window.addEventListener('storage', e => { if (!e.key || /-auth-token$/.test(e.key)) ocRefreshAccountWords(); });

// The menu bar slides away while scrolling down and comes back on the way up,
// so phones get the whole screen for reading (owner, 29 Nov 2026). Never while
// the menu is open, near the top, or for visitors who ask for reduced motion.
(function () {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var lastY = 0, ticking = false;
  function update() {
    ticking = false;
    var h = document.querySelector('.g-header');
    if (!h) return;
    var y = window.scrollY, menuOpen = document.querySelector('.g-menu[data-open="true"]');
    if (menuOpen || y < 160 || y < lastY - 4) h.classList.remove('is-tucked');
    else if (y > lastY + 4) h.classList.add('is-tucked');
    h.classList.toggle('is-scrolled', y > 8);
    if (Math.abs(y - lastY) > 4) lastY = y;
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  document.addEventListener('focusin', function (e) { var h = document.querySelector('.g-header'); if (h && h.contains(e.target)) h.classList.remove('is-tucked'); });
})();
