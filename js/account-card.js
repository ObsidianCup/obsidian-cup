// Player card extras (owner, 30 Nov 2026), runs after js/account-player.js:
// * holographic card (no gold or silver editions: owner, 30 Nov 2026): tilts and shines under the pointer or a finger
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


    // ---- card face, game-style (owner, 30 Nov 2026: "design the player card better") ----
    // Corner: jersey number and position, like a football-game card. A tick next
    // to the name when the ID is checked. A clean row of numbers at the bottom.
    // Everything is read from what js/account.js already fills in.
    var ABBR = { outside_hitter: 'OH', setter: 'S', middle_blocker: 'MB', opposite: 'OPP', libero: 'L', goalkeeper: 'GK', defender: 'DEF', winger: 'W', pivot: 'PIV', midfielder: 'MID', forward: 'FW' };
    var ART = { setter: 'set', libero: 'dig', goalkeeper: 'fb-strike', defender: 'fb-strike', winger: 'fb-strike', pivot: 'fb-strike', midfielder: 'fb-strike', forward: 'fb-strike' };
    var corner = document.createElement('div'); corner.className = 'pc-corner'; corner.setAttribute('aria-hidden', 'true');
    corner.innerHTML = '<b class="pc-num"></b><span class="pc-pos"></span>';
    card.appendChild(corner);
    var brand = document.createElement('div'); brand.className = 'pc-brand'; brand.setAttribute('aria-hidden', 'true');
    brand.innerHTML = '<img src="../assets/logo-oc.svg" alt="" width="28" height="20" />';
    card.appendChild(brand);
    var nameEl = $('#pcName'), tick = document.createElement('span');
    tick.className = 'pc-tick'; tick.hidden = true;
    tick.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2l2.4 1.8 3-.2 1 2.8 2.6 1.6-.7 2.9 1.3 2.7-2.3 1.9-.4 3-3 .4-1.9 2.3-2.7-1.3-2.9.7-1.6-2.6-2.8-1 .2-3L2 12l1.8-2.4-.2-3 2.8-1L8 2.9l2.9.7z" fill="currentColor"/><path d="M8 12.2l2.6 2.6L16.2 9" fill="none" stroke="#0b1012" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    if (nameEl) {   // name and tick side by side
      var row = document.createElement('span'); row.className = 'pc-namerow';
      nameEl.parentNode.insertBefore(row, nameEl); row.appendChild(nameEl); row.appendChild(tick);
    }
    // the ID status chip moves under the code; the facts row becomes Born / Age / Level
    var facts = card.querySelector('.acct-pc-facts'), idChip = $('#pcId');
    if (idChip) { var who = card.querySelector('.acct-pc-who'); if (who) who.appendChild(idChip); }
    if (facts) {
      var idRow = facts.querySelector('#pcId') ? null : facts.children[1];
      if (idRow && !idRow.querySelector('#pcDob')) idRow.remove();
      ['age', 'level'].forEach(function (k) {
        var d = document.createElement('div'); d.dataset.fact = k;
        d.innerHTML = '<dt data-t="' + (k === 'age' ? 'idcAge' : 'lvYourLevel') + '"></dt><dd></dd>';
        facts.appendChild(d);
      });
      if (typeof ocApplyText === 'function') ocApplyText(facts);
    }
    function face() {
      var num = card.dataset.jersey, posKey = card.dataset.positionKey || '';
      corner.querySelector('.pc-num').textContent = num || '';
      corner.querySelector('.pc-pos').textContent = posKey ? (ABBR[posKey] || posKey.slice(0, 3).toUpperCase()) : '';
      corner.hidden = !num && !posKey;
      tick.hidden = card.dataset.verified !== '1';
      tick.title = typeof t === 'function' ? t('cardIdOk') : 'ID checked';
      if (idChip) idChip.hidden = card.dataset.verified === '1';
      var art = ART[posKey] || (card.dataset.sport === 'football' ? 'fb-strike' : 'jump');
      card.style.setProperty('--pc-art', 'url("../assets/lineart/' + art + '.svg")');
      if (facts) {
        var dob = window.ocProfileDob || '', age = typeof ocAge === 'function' && dob ? ocAge(dob) : null;
        var a = facts.querySelector('[data-fact="age"] dd'), l = facts.querySelector('[data-fact="level"] dd');
        if (a) a.textContent = age == null ? '—' : (typeof ocLang === 'function' && ocLang() === 'bn' ? String(age).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }) : String(age));
        if (l) l.textContent = card.dataset.level || '—';
        var dd = $('#pcDob');
        if (dd && dob) dd.textContent = new Date(dob + 'T00:00:00').toLocaleDateString(typeof ocLang === 'function' && ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      }
    }
    ['oc:card', 'oc:story', 'oc:language'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(face, 0); }); });
    setTimeout(face, 0);

    // ---- tilt and shine ----
    // Smooth tilt (owner, 2 Dec: "rusty"): the card's box is measured once when the pointer arrives
    // (measuring a tilted card every frame made the angle wobble), each frame moves part of the way
    // to the target angle instead of restarting a CSS transition, and leaving eases back.
    function makeTilt(el, amt) {
      var cur = { x: 0.5, y: 0.3 }, goal = { x: 0.5, y: 0.3 }, box = null, raf = 0, on = false;
      function put() {
        el.style.setProperty('--mx', (cur.x * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (cur.y * 100).toFixed(1) + '%');
        el.style.setProperty('--rx', ((0.5 - cur.y) * amt.rx).toFixed(2) + 'deg');
        el.style.setProperty('--ry', ((cur.x - 0.5) * amt.ry).toFixed(2) + 'deg');
        el.style.setProperty('--hue', Math.round(cur.x * 140 + cur.y * 80) + 'deg');
      }
      function step() {
        raf = 0;
        cur.x += (goal.x - cur.x) * 0.18; cur.y += (goal.y - cur.y) * 0.18;
        put();
        var settled = Math.abs(goal.x - cur.x) < 0.002 && Math.abs(goal.y - cur.y) < 0.002;
        if (!settled) raf = requestAnimationFrame(step);
        else if (!on) el.classList.remove('is-tilting');
      }
      function kick() { el.classList.add('is-tilting'); if (!raf) raf = requestAnimationFrame(step); }
      function measure() { box = el.getBoundingClientRect(); }
      window.addEventListener('scroll', function () { box = null; }, { passive: true });
      window.addEventListener('resize', function () { box = null; });
      return {
        to: function (clientX, clientY) {   // pointer position on screen
          if (!box) measure();
          on = true;
          goal.x = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
          goal.y = Math.min(1, Math.max(0, (clientY - box.top) / box.height));
          kick();
        },
        set: function (x, y) { on = true; goal.x = x; goal.y = y; kick(); },   // 0..1 (phone tilt)
        rest: function () { on = false; box = null; goal.x = 0.5; goal.y = 0.3; kick(); }
      };
    }
    var tilt = makeTilt(card, { rx: 10, ry: 12 });
    var touchAt = 0;
    function move(e) {
      if (still || gyroOn || e.target.closest('button, a, label, input, select')) return;
      // A finger only tilts the card while it rests on it, never at the start of a scroll.
      if (e.pointerType === 'touch' && Date.now() - touchAt < 200) return;
      tilt.to(e.clientX, e.clientY);
    }
    function leave() { if (!gyroOn) tilt.rest(); }
    card.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') touchAt = Date.now(); });
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerleave', leave);
    card.addEventListener('pointercancel', leave);
    card.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') leave(); });

    // ---- full-screen ID card ----
    var ov = $('#idOverlay'), lastFocus = null;
    document.body.appendChild(ov);   // above the menu bar: <main> has its own layer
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
      var idb = $('#pcId'); $('#idcId').innerHTML = idb ? idb.outerHTML.replace(' id="pcId"', '').replace(/ hidden(="")?/, '') : '';
      var team = $('#pcTeams strong'); $('#idcTeam').textContent = team ? team.textContent : '';
      var ABBR2 = { outside_hitter: 'OH', setter: 'S', middle_blocker: 'MB', opposite: 'OPP', libero: 'L', goalkeeper: 'GK', defender: 'DEF', winger: 'W', pivot: 'PIV', midfielder: 'MID', forward: 'FW' };
      var pk = card.dataset.positionKey || '';
      $('#idcNum').textContent = card.dataset.jersey || '';
      $('#idcPos').textContent = pk ? (ABBR2[pk] || pk.slice(0, 3).toUpperCase()) : '';
      $('#idcTick').hidden = card.dataset.verified !== '1';
      $('#idcCard').style.setProperty('--pc-art', getComputedStyle(card).getPropertyValue('--pc-art') || 'url("../assets/lineart/jump.svg")');
      $('#idcCard').classList.toggle('is-live', card.classList.contains('is-live'));
      $('#idcCard').style.setProperty('--live', getComputedStyle(card).getPropertyValue('--live') || '#d7e9ec');
    }
    // Phones: the card follows how the phone is tilted (iPhones ask once for
    // permission; this only runs after a tap, as the browser requires).
    var gyroOn = false, base = null, gyroRaw = null, gyroCount = 0;
    function onTilt(e) {
      if (e.beta == null || e.gamma == null || document.hidden) return;
      if (!base) base = { b: e.beta, g: e.gamma };
      // The resting position follows the phone slowly, so holding it at a new angle recentres the card.
      base.b += (e.beta - base.b) * 0.01; base.g += (e.gamma - base.g) * 0.01;
      var dx = Math.max(-1, Math.min(1, (e.gamma - base.g) / 22)), dy = Math.max(-1, Math.min(1, (e.beta - base.b) / 22));
      // Readings are noisy: keep a smoothed value, and let the cards' own easing do the rest.
      gyroRaw = gyroRaw ? { x: gyroRaw.x + (dx - gyroRaw.x) * 0.3, y: gyroRaw.y + (dy - gyroRaw.y) * 0.3 } : { x: dx, y: dy };
      if ((gyroCount++) % 2) return;   // about 30 updates a second is plenty
      var x = 0.5 + gyroRaw.x * 0.9, y = 0.5 + gyroRaw.y * 0.9;
      tilt.set(Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y)));
      if (bigTilt) bigTilt.set(Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y)));
    }
    function enableGyro() {
      base = null; gyroRaw = null;
      if (gyroOn || still || !window.DeviceOrientationEvent || !window.matchMedia('(pointer: coarse)').matches) return;
      var start = function () { gyroOn = true; window.addEventListener('deviceorientation', onTilt); };
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(function (st) { if (st === 'granted') start(); }).catch(function () {});
      } else start();
    }
    function show() {
      enableGyro();
      fill(); lastFocus = document.activeElement;
      ov.hidden = false; document.documentElement.classList.add('idc-on');
      if (typeof ocLayerOpened === 'function') ocLayerOpened(hide);   // the phone's Back button closes the card
      ov.scrollTop = 0;
      $('#idcClose').focus({ preventScroll: true });   // start at the top of the card, not at the button
    }
    function hide() {
      ov.hidden = true; document.documentElement.classList.remove('idc-on');
      if (typeof ocLayerClosed === 'function') ocLayerClosed();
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
      if (e.key === 'Tab') {   // keep focus inside the full-screen card
        var f = Array.prototype.slice.call(ov.querySelectorAll('button, input'));
        var i = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    });

    // ---- "Save my card": a 1080 x 1920 story image made in the browser ----
    // Nothing is uploaded anywhere; the player chooses what shows.
    function loadImg(src) {
      return new Promise(function (res) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = src; });
    }
    function tinted(img, w, h, colour) {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
      x.globalCompositeOperation = 'source-in'; x.fillStyle = colour; x.fillRect(0, 0, w, h);
      return c;
    }
    function fit(ctx, text, max, size, weight, family) {
      var s = size;
      do { ctx.font = weight + ' ' + s + 'px ' + family; s -= 4; } while (ctx.measureText(text).width > max && s > 40);
      return s + 4;
    }
    async function makeImage() {
      var W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d');
      if (document.fonts && document.fonts.load) {
        await Promise.all(['600 120px Unbounded', '500 60px Unbounded', '400 40px Figtree', '500 40px Figtree'].map(function (f) { return document.fonts.load(f).catch(function () {}); }));
      }
      var D = "'Unbounded', sans-serif", B = "'Figtree', sans-serif";
      // background: the site's black with a soft light at the top
      x.fillStyle = '#0b1012'; x.fillRect(0, 0, W, H);
      var g = x.createRadialGradient(W / 2, 0, 0, W / 2, 0, 1100);
      g.addColorStop(0, 'rgba(215,233,236,0.20)'); g.addColorStop(1, 'rgba(215,233,236,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      // the owner's drawing, faint, behind everything
      var sport = (card.querySelector('.acctx-art-fb') ? 'fb-strike' : 'jump');
      var art = await loadImg('../assets/lineart/' + sport + '.svg');
      if (art) {
        // the whole figure on the left, glowing; the glow and the figure fade out downwards
        var ah = 1080, aw = ah * (art.naturalWidth / art.naturalHeight || 0.7);
        var ax = 20, ay = 210, ink = tinted(art, aw, ah, '#d7e9ec');
        var layer = document.createElement('canvas'); layer.width = W; layer.height = H;
        var l = layer.getContext('2d');
        // glow only: draw the figure far off the canvas and keep just its shadow
        l.shadowColor = 'rgba(159, 216, 230, 0.6)'; l.shadowBlur = 54; l.shadowOffsetX = 20000;
        l.drawImage(ink, ax - 20000, ay, aw, ah); l.drawImage(ink, ax - 20000, ay, aw, ah);
        l.shadowColor = 'transparent'; l.shadowBlur = 0; l.shadowOffsetX = 0;
        l.globalAlpha = 0.34; l.drawImage(ink, ax, ay, aw, ah); l.globalAlpha = 1;
        // fade out: strong at the top, gone towards the bottom and the far side
        l.globalCompositeOperation = 'destination-in';
        var fv = l.createLinearGradient(0, ay, 0, ay + ah);
        fv.addColorStop(0, 'rgba(0,0,0,1)'); fv.addColorStop(0.55, 'rgba(0,0,0,0.75)'); fv.addColorStop(1, 'rgba(0,0,0,0)');
        l.fillStyle = fv; l.fillRect(0, 0, W, H);
        x.drawImage(layer, 0, 0);
        // keep the name and details readable over the drawing
        var veil = x.createLinearGradient(0, 860, 0, 1500);
        veil.addColorStop(0, 'rgba(11,16,18,0)'); veil.addColorStop(0.35, 'rgba(11,16,18,0.55)'); veil.addColorStop(1, 'rgba(11,16,18,0.8)');
        x.fillStyle = veil; x.fillRect(0, 860, W, 640);
      }
      // logo and label
      var logo = await loadImg('../assets/logo-oc.svg');
      if (logo) x.drawImage(tinted(logo, 140, 100, '#eeeae3'), 90, 110, 112, 80);
      x.fillStyle = '#c9cfd0'; x.font = '500 34px ' + B; x.textBaseline = 'middle';
      x.fillText((typeof t === 'function' ? t('idcLabel') : 'Player ID').toUpperCase(), 230, 152);
      // photo or initials in a circle
      var cx = W - 250, cy = 520, r = 165;   // photo on the right, clear of the drawing
      var showPhoto = $('#scPhoto').checked, src = $('#pcImg');
      x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.closePath();
      x.fillStyle = '#151c1f'; x.fill(); x.clip();
      var ph = showPhoto && src && !src.hidden && src.src ? await loadImg(src.src) : null;
      if (ph) { var s = Math.max(2 * r / ph.naturalWidth, 2 * r / ph.naturalHeight); x.drawImage(ph, cx - ph.naturalWidth * s / 2, cy - ph.naturalHeight * s / 2, ph.naturalWidth * s, ph.naturalHeight * s); }
      else { x.fillStyle = '#eeeae3'; x.font = '600 130px ' + D; x.textAlign = 'center'; x.fillText(txt('#pcInitials') || '', cx, cy + 8); x.textAlign = 'left'; }
      x.restore();
      x.lineWidth = 6; x.strokeStyle = 'rgba(215,233,236,0.75)'; x.beginPath(); x.arc(cx, cy, r + 4, 0, Math.PI * 2); x.stroke();
      x.lineWidth = 24; x.strokeStyle = 'rgba(215,233,236,0.07)'; x.beginPath(); x.arc(cx, cy, r + 22, 0, Math.PI * 2); x.stroke();
      // name and code
      x.textAlign = 'center'; x.fillStyle = '#eeeae3';
      var name = txt('#pcName');
      fit(x, name, W - 160, 132, 600, D); x.fillText(name, W / 2, 1010);
      x.fillStyle = '#d7e9ec'; x.font = '500 54px ' + D; x.fillText(txt('#pcCode'), W / 2, 1110);
      // level and honours
      var y = 1250;
      x.strokeStyle = 'rgba(215,233,236,0.22)'; x.lineWidth = 2; x.beginPath(); x.moveTo(160, y - 60); x.lineTo(W - 160, y - 60); x.stroke();
      if ($('#scLevel').checked && card.dataset.level) {
        x.fillStyle = '#a7b0b2'; x.font = '400 34px ' + B; x.fillText(typeof t === 'function' ? t('lvYourLevel') : 'Level', W / 2, y); y += 56;
        x.fillStyle = '#eeeae3'; x.font = '500 46px ' + D; x.fillText(card.dataset.level, W / 2, y); y += 96;
      }
      var hon = []; try { hon = JSON.parse(card.dataset.honours || '[]'); } catch (e2) { hon = []; }
      if ($('#scHonours').checked && hon.length) {
        x.fillStyle = '#a7b0b2'; x.font = '400 34px ' + B; x.fillText(typeof t === 'function' ? t('trTitle') : 'Honours', W / 2, y); y += 58;
        x.fillStyle = '#eeeae3';
        hon.slice(0, 3).forEach(function (h) { fit(x, h, W - 200, 40, 500, B); x.fillText(h, W / 2, y); y += 58; });
      }
      // where to find us
      x.fillStyle = '#eeeae3'; x.font = '600 44px ' + D; x.fillText('Obsidian Cup', W / 2, H - 190);
      x.fillStyle = '#a7b0b2'; x.font = '400 34px ' + B; x.fillText(location.host + '  ·  @obsidian.volleyball', W / 2, H - 128);
      return await new Promise(function (res) { c.toBlob(res, 'image/png'); });
    }
    $('#scSave').addEventListener('click', async function () {
      var b = this, msg = $('#scMsg');
      if (b.dataset.busy) return; b.dataset.busy = '1';
      msg.textContent = typeof t === 'function' ? t('scMaking') : 'Making your card…';
      try {
        var blob = await makeImage();
        var name = 'obsidian-cup-' + (txt('#pcCode') || 'card').toLowerCase() + '.png';
        var file = window.File ? new File([blob], name, { type: 'image/png' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] }) && window.matchMedia('(pointer: coarse)').matches) {
          var gone = await navigator.share({ files: [file] }).then(function () { return false; }, function (e) { return e && e.name === 'AbortError'; });
          if (gone) { msg.textContent = ''; return; }   // closed the share sheet
        } else if (typeof ocInApp === 'function' && ocInApp()) {
          msg.textContent = t('inAppSave'); return;      // Instagram's browser cannot save files
        } else {
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        }
        msg.textContent = typeof t === 'function' ? t('scDone') : 'Saved.';
      } catch (err) {
        msg.textContent = typeof t === 'function' ? t('scFail') : 'Could not make the image.';
      } finally { delete b.dataset.busy; }
    });
    window.ocMakeCardImage = makeImage;   // for the site tests
    // the ID card tilts too
    var big = $('#idcCard');
    var bigTilt = makeTilt(big, { rx: 8, ry: 10 });
    big.addEventListener('pointermove', function (e) {
      if (still || gyroOn || e.pointerType === 'touch') return;
      bigTilt.to(e.clientX, e.clientY);
    });
    big.addEventListener('pointerleave', function () { if (!gyroOn) bigTilt.rest(); });

    // ---- more badges, from approved seasons only ----
    var EXTRA = [
      { id: 'og', name: 'ppBOg', how: 'ppBOgHow', icon: '<path d="M12 2l2.6 6.2L21 9l-5 4.4L17.5 20 12 16.7 6.5 20 8 13.4 3 9l6.4-.8z"/>', earned: function () { return card.dataset.og === '1'; } },
      { id: 'veteran', name: 'ppBVeteran', how: 'ppBVeteranHow', icon: '<path d="M6 3h12v6l-6 4-6-4z"/><path d="M6 13l6 4 6-4M6 17l6 4 6-4"/>', earned: function () { return Number(card.dataset.seasons || 0) >= 2; } },
      { id: 'founding', name: 'ppBFounding', how: 'ppBFoundingHow', icon: '<path d="M4 20h16M6 20V10l6-6 6 6v10"/><path d="M10 20v-5h4v5"/>', earned: function () { return !!txt('#pcCode') && (!SITE_CONFIG.foundingUntil || new Date(card.dataset.joined || 0) < new Date(SITE_CONFIG.foundingUntil + 'T00:00:00+06:00')); } }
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
      if (window.ocStampSync) ocStampSync(list);
      count();
    }
    // "3 of 7 earned": worked out again whenever any badge changes, not only these three
    function count() {
      var list = $('.pp-badge-list'), head = $('.pp-badges-head'); if (!list || !head) return;
      var all = list.querySelectorAll('.pp-badge');
      var cnt = head.querySelector('.pp-badges-count');
      if (!cnt) { cnt = document.createElement('p'); cnt.className = 'pp-badges-count'; head.querySelector('.pp-h').after(cnt); }
      var bd = function (v) { v = String(v); return ocLang() === 'bn' ? v.replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }) : v; };
      var text = t('ppBadgesCount', { n: bd(list.querySelectorAll('.pp-badge.is-earned').length), total: bd(all.length) });
      if (cnt.textContent !== text) cnt.textContent = text;
    }
    window.ocBadgeCount = count;
    ['oc:language', 'oc:card'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(badges, 0); }); });
    document.addEventListener('oc:story', badges);
    setTimeout(badges, 0);
  });
})();
