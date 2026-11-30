// Home page: sport tabs (Volleyball / Futsal) and account-only sections.
(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    if (typeof SITE_CONFIG !== 'undefined' && SITE_CONFIG.accountsEnabled) {   // a const is not on window
      document.querySelectorAll('[data-needs-accounts]').forEach(el => { el.hidden = false; });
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
