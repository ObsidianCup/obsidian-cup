/* ============================================
   OBSIDIAN CUP — Player account page
   Log in / sign up, consent step, autosaving profile, player code.
   All permissions are enforced by the database (see supabase/migrations).
   ============================================ */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const PAGE = location.origin + location.pathname;          // .../pages/account.html
  const LEGAL_LANG = 'en';   // documents players agree to; becomes 'bn' when a Bangla version is published

  let db, user = null, profile = null, consents = {}, authMode = 'login', recovering = false;

  // What the confirmation / reset link put in the address, read before the
  // login library tidies it away.
  const LINK = (() => {
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    const q = new URLSearchParams(location.search);
    return {
      error: h.get('error_description') || q.get('error_description') || h.get('error') || q.get('error'),
      expired: /expired|invalid/i.test((h.get('error_code') || q.get('error_code') || '') + ' ' + (h.get('error_description') || q.get('error_description') || '')),
      fromEmail: !!(h.get('type') || q.get('code') || h.get('access_token')),
      recovery: h.get('type') === 'recovery' || q.get('type') === 'recovery',
    };
  })();
  let linkNoticeShown = false;
  let authNotice = null;      // shown on the log-in screen after signing out (deletion requested)
  let deleting = false;       // true while a deletion request is being made

  // ---------- Views ----------
  let lastView = '';
  // "Step 2 of 5" above every page between signing up and the open account
  const STEPS = ['consent', 'sports', 'required', 'level', 'history'];
  function stepLine(view) {
    const n = STEPS.indexOf(view) + 1, box = n && $(`[data-view="${view}"]`); if (!box) return;
    let el = box.querySelector('.acct-steps'); if (!el) { el = document.createElement('p'); el.className = 'acct-steps'; box.prepend(el); }
    const nf = x => ocLang() === 'bn' ? x.toLocaleString('bn-BD') : String(x);
    el.innerHTML = `<strong>${ocEscape(t('stepOf', { n: nf(n), all: nf(STEPS.length) }))}</strong> <span>${ocEscape(t('stepThen'))}</span>`;
  }
  document.addEventListener('oc:language', () => stepLine(lastView));
  function show(view) {
    $$('[data-view]').forEach(el => { el.hidden = el.dataset.view !== view; });
    $('#main').classList.toggle('acct-wrap-app', view === 'app');   // player card beside the profile on wide screens
    stepLine(view);
    window.scrollTo(0, 0);
    // A new step: screen readers start at its heading, and Tab carries on from there.
    // Not on the first screen, which the browser reads by itself.
    if (lastView && lastView !== 'loading' && lastView !== view) {
      const h = $(`[data-view="${view}"] h1`);
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    }
    lastView = view;
    // Outside the auth callback, so the login library is not blocked.
    if (view === 'newpass') setTimeout(() => newpassFactor().catch(() => {}), 0);
  }

  // A reset link counts as the first step only. For an account with two-step login,
  // Supabase refuses a new password until the app code is checked too. Returns the
  // authenticator to check, or null when no code is needed, and shows or hides the box.
  async function newpassFactor() {
    const { data: lvl, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    let factor = null;
    if (lvl.currentLevel !== 'aal2') {
      const { data: f, error: err } = await db.auth.mfa.listFactors();
      if (err) throw err;
      factor = (f.totp || []).find(x => x.status === 'verified') || null;
    }
    $('#newpassCodeField').hidden = !factor;
    return factor;
  }
  const msgTimers = {};
  function msg(boxId, text, kind) {
    const box = document.getElementById(boxId);
    if (!box) return;
    clearTimeout(msgTimers[boxId]);
    box.innerHTML = text ? `<p class="acct-msg acct-msg-${kind || 'info'}">${ocEscape(text)}</p>` : '';
    // A success note goes away by itself; errors stay until fixed.
    if (text && kind === 'ok') msgTimers[boxId] = setTimeout(() => { box.innerHTML = ''; }, 3500);
  }

  // A form's answer sits right above the button that was pressed, and is brought into view:
  // at the top of the card it was off the screen on a phone (owner, 25 Dec 2026).
  // `fields` are the inputs to outline in red until the player types again.
  function formMsg(boxId, text, kind, fields) {
    msg(boxId, text, kind);
    (fields || []).forEach(id => {
      const input = document.getElementById(id);
      input.setAttribute('aria-invalid', 'true');
      input.addEventListener('input', () => input.removeAttribute('aria-invalid'), { once: true });
    });
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(boxId).scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'nearest' });
  }
  function clearAuthErr() {
    msg('authErr', '');
    $$('#authForm [aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  }

  // Screen readers: the hint and the error under a box are read together with it, and answers
  // from the page ("Saved", "Check the marked fields") are spoken.
  let helpId = 0;
  function linkHelp(root) {
    $$('.acct-field, .lv-q, #idParent', root).forEach(f => {
      const own = q => $$(q, f).filter(e => e.closest('.acct-field, .lv-q, #idParent') === f);
      const help = own('.acct-hint, .acct-err');
      help.forEach(h => { if (!h.id) h.id = 'help' + (++helpId); });
      const box = f.matches('.lv-q') ? [f] : own('input, select, textarea').filter(i => !i.id.endsWith('_cc'));
      if (help.length) box.forEach(i => i.setAttribute('aria-describedby', help.map(h => h.id).join(' ')));
    });
  }
  function errMark(el, text) {
    if (!el) return;
    el.textContent = text || '';
    if (!el.id) return;
    $$(`[aria-describedby~="${el.id}"]`).forEach(i => { if (i.matches('input, select, textarea')) i.setAttribute('aria-invalid', text ? 'true' : 'false'); });
  }

  // ---------- Start ----------
  document.addEventListener('DOMContentLoaded', async () => {
    linkHelp(document);
    $$('[data-err]').forEach(e => e.setAttribute('aria-live', 'polite'));   // these appear after leaving a box
    $$('[id$="Msg"]').forEach(b => { if (!b.getAttribute('role')) b.setAttribute('role', 'status'); });
    ocApplyText();
    // Someone already logged in on this device: use the wide layout from the start,
    // so the page does not jump sideways when the account appears.
    if (typeof ocSignedIn === 'function' && ocSignedIn()) $('#main').classList.add('acct-wrap-app');
    db = ocClient();
    $('[data-reload]').addEventListener('click', (e) => { e.preventDefault(); location.reload(); });
    $('#retryBtn').addEventListener('click', () => { if (user) route(); else location.reload(); });
    window.addEventListener('online', () => { if (user && !$('[data-view="retry"]').hidden) route(); });
    if (!db) { show(window.supabase ? 'off' : 'retry'); return; }   // no login library: it did not arrive
    if (SITE_CONFIG.googleLogin) { $('#googleBtn').hidden = !!ocInApp(); $('#googleOr').hidden = false; renderInApp(); }
    wireAuth();
    loadCaptcha();
    wireConsent();
    wireProfile();
    wireSportsPick();
    wireLevel();
    wireLevelForm();
    wireHistory();
    wireIdCard();
    wireRequired();
    wireDelete();
    ocStickyFit($('#playerCard'), 96);
    // Pick up the organiser's live-card switch when the player comes back to the page.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && profile) { liveOn = null; renderLive(); } });
    // The organiser switches the live card on at the gate: open pages pick it up
    // within about 20 seconds, without a reload (owner, 30 Nov 2026).
    setInterval(() => { if (!document.hidden && profile && !$('[data-view="app"]').hidden) { liveOn = null; renderLive(); } }, 20000);
    $$('[data-action="signout"]').forEach(b => b.addEventListener('click', async () => {
      const { error } = await db.auth.signOut();
      if (error) showStatus(ocErrorMessage(error), true);   // no internet: say so, the button did nothing before
    }));
    $$('[data-go]').forEach(b => b.addEventListener('click', () => { msg('authMsg', ''); clearAuthErr(); show(b.dataset.go); }));
    document.addEventListener('oc:language', () => { renderInApp(); renderConsentTexts(); if (profile) { renderHome(); renderDobInfo(); fillShirtSizes(); renderMySports(); renderLevel(); renderStory(); renderIdCard(); if (!$('[data-view="level"]').hidden && !$('#lvForm').hidden) fillLevelForm(); if (!$('#hiPickWrap').hidden && HIST) renderSeasonPicker(); renderNotSure(); } renderPositions(); setAuthMode(authMode); });

    // A reset-password link: always ask for the new password first, even if
    // the login library's "recovery" signal arrives late or not at all.
    if (LINK.recovery && !LINK.error) { recovering = true; show('loading'); }
    db.auth.onAuthStateChange((event, session) => {
      setTimeout(() => { if (typeof ocRefreshAccountWords === 'function') ocRefreshAccountWords(); }, 0);   // menu: "My account" / "Log in"
      if (event === 'PASSWORD_RECOVERY') { recovering = true; show('newpass'); return; }
      // Coming back to the page from another app fires "signed in" again. The account is
      // already open: loading it again would empty half-filled boxes and jump to the top.
      const open = $('[data-view="loading"]').hidden && $('[data-view="auth"]').hidden;
      const same = !!(user && session && profile && user.id === session.user.id && open);
      user = session ? session.user : null;
      if (same && !recovering && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')) return;
      if (recovering) {
        if (session) { show('newpass'); history.replaceState(null, '', location.pathname); }
        else if (event === 'INITIAL_SESSION') { recovering = false; setTimeout(route, 0); }
        return;
      }
      // Run outside the auth callback so database calls are not blocked.
      setTimeout(route, 0);
    });
  });

  // Inside Instagram's own browser Google refuses to log in: say so before the tap, with a way out.
  function renderInApp() {
    const app = ocInApp();
    $('#inAppNote').hidden = !app || !SITE_CONFIG.googleLogin;
    if (!app) return;
    $('#inAppText').textContent = t(app === 'android' ? 'inAppGoogle' : 'inAppGoogleIos');
    const a = $('#inAppOpen');
    a.hidden = app !== 'android';
    // Android opens this kind of address in the phone's real browser. A team link keeps its code.
    const code = window.ocTeamInvite ? ocTeamInvite() : '';
    a.href = 'intent://' + location.host + location.pathname + (code ? '?join=' + encodeURIComponent(code) : '') + '#Intent;scheme=https;package=com.android.chrome;end';
  }

  async function route() {
    if (!user) {
      profile = null; setAuthMode(authMode); show('auth');
      if (authNotice) { msg('authMsg', authNotice, 'info'); authNotice = null; return; }
      if (!linkNoticeShown && (LINK.error || LINK.fromEmail)) {
        linkNoticeShown = true;
        msg('authMsg', LINK.error ? t(LINK.expired ? 'linkExpired' : 'linkCancelled') : t('emailConfirmed'), LINK.error ? 'error' : 'ok');
        history.replaceState(null, '', location.pathname);
      } else if (window.ocHasTeamInvite && ocHasTeamInvite() && !$('#authMsg').textContent) msg('authMsg', t('tmJoinLogin'), 'info');
      return;
    }
    if (LINK.error || LINK.fromEmail) history.replaceState(null, '', location.pathname);
    show('loading');
    const ok = await loadEverything();
    if (!ok) { show('retry'); return; }   // still logged in: no log-in form, only another try
    // Logging in again within the 14 days keeps the account.
    let welcomeBack = false;
    if (profile.deletion_requested_at && !deleting) {
      const { data: kept } = await db.rpc('cancel_account_deletion');
      if (kept) { profile.deletion_requested_at = null; welcomeBack = true; }
    }
    if (deleting) return;
    if (!(profile.legal_name || '').trim()) {
      const meta = (user && user.user_metadata) || {};
      const given = String(meta.full_name || meta.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      if (given) {
        const { error } = await db.from('profiles').update({ legal_name: given }).eq('id', user.id);
        if (!error) profile.legal_name = given;
      }
    }
    const missing = OC_SIGNUP_REQUIRED.filter(k => !(consents[k] && consents[k].choice === 'accepted' && consents[k].doc_version === OC_LEGAL[k]));
    if (missing.length) { renderConsentTexts(); show('consent'); return; }
    if (!(profile.sports || []).length) { msg('sportsMsg', ''); show('sports'); return; }
    if (needsRequired()) { fillRequired(); show('required'); return; }
    if (!isYoung(profile.date_of_birth) && !profile.lvl_answered_at) { fillLevelForm(); show('level'); return; }
    if (!isYoung(profile.date_of_birth) && profile.played_before == null && !hiLaterThisVisit) { await openHistory(false); return; }
    await Promise.all([loadMyLevel(), loadHistoryLists(), loadMyStory(), loadIdSubmission()]);
    fillForm();
    renderHome();
    renderStory();
    renderIdCard();
    show('app');
    msg('appMsg', welcomeBack ? t('deleteCancelled') : '', 'info');
  }

  async function loadEverything() {
    let tries = 0;
    while (tries < 3) {
      const { data, error } = await db.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (error) return false;
      if (data) { profile = data; break; }
      tries++;                                   // profile is created by a database trigger; wait a moment
      await new Promise(r => setTimeout(r, 700));
    }
    if (!profile) return false;
    const { data: c, error: ce } = await db.from('my_consents').select('*');
    if (ce) return false;
    consents = {};
    (c || []).forEach(r => { consents[r.doc_key] = r; });
    return true;
  }

  // ---------- Delete account ----------
  // A confirmation box that names the account. Cancel has focus first; Escape,
  // Cancel or a click outside closes it and focus goes back to the button.
  function wireDelete() {
    const dlg = $('#deleteDialog'), open = $('#deleteOpen'), btn = $('#deleteConfirm');
    const word = $('#deleteWord');
    const shut = () => { if (dlg.open) dlg.close(); };
    dlg.addEventListener('close', () => { word.value = ''; msg('deleteMsg', ''); word.removeAttribute('aria-invalid'); open.focus(); });
    open.addEventListener('click', () => {
      const name = (profile && (profile.legal_name || profile.display_name)) || (user && user.email) || '';
      const code = (profile && profile.player_code) || '';
      $('#deleteDlgTitle').textContent = code ? t('deleteDlgTitle', { name, code }) : t('deleteDlgTitle', { name, code: '—' }).replace(' (—)', '');
      $('#deleteDlgWhen').textContent = t('deleteDlgWhen');
      dlg.showModal();
      $('#deleteCancel').focus();
    });
    $('#deleteCancel').addEventListener('click', shut);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) shut(); });   // the dimmed area outside the box
    // Check the word when leaving the box; clear the message as soon as it is edited.
    word.addEventListener('blur', () => {
      const v = word.value.trim();
      if (v && v !== 'DELETE') { msg('deleteMsg', t('deleteErrWord'), 'error'); word.setAttribute('aria-invalid', 'true'); }
    });
    word.addEventListener('input', () => { msg('deleteMsg', ''); word.removeAttribute('aria-invalid'); });
    $('#deleteForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (ocIsBusy(btn)) return;
      const v = word.value.trim();
      if (v !== 'DELETE') { msg('deleteMsg', t('deleteErrWord'), 'error'); word.setAttribute('aria-invalid', 'true'); word.focus(); return; }
      ocBusy(btn, true);
      const busyText = setTimeout(() => { btn.textContent = t('deleteBusy'); }, 100);   // only if it takes a moment
      const done = () => { clearTimeout(busyText); ocBusy(btn, false); btn.textContent = t('deleteConfirmBtn'); };
      deleting = true;
      const { data, error } = await db.rpc('request_account_deletion', { p_confirm: v });
      done();
      if (error) {
        deleting = false;
        const m = (error.message || '') + ' ' + (error.hint || '');
        msg('deleteMsg', /login_again/.test(m) ? t('deleteErrLogin') : /captain_of_active_team/.test(m) ? t('deleteErrCaptain')
          : /on_team_after_deadline/.test(m) ? t('deleteErrDeadline') : /confirm_word/.test(m) ? t('deleteErrWord') : ocErrorMessage(error), 'error');
        return;
      }
      const date = new Date(data).toLocaleDateString(ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dhaka' });
      authNotice = t('deleteDone', { date });
      shut();
      await db.auth.signOut();
      deleting = false;
    });
  }

  // ---------- Log in / sign up ----------
  function setAuthMode(mode) {
    authMode = mode;
    $$('.acct-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === mode)));
    const signup = mode === 'signup';
    $('#authTitle').textContent = t(signup ? 'authTitleSignup' : 'authTitleLogin');
    $('#authSubmit').textContent = t(signup ? 'btnSignup' : 'btnLogin');
    $('#authPassword').autocomplete = signup ? 'new-password' : 'current-password';
    $('#authEmailLabel').textContent = t(signup ? 'email' : 'emailOrCode');
    $('#authEmail').autocomplete = signup ? 'email' : 'username';
    $('#authEmail').inputMode = signup ? 'email' : 'text';
    $('#passwordHint').hidden = !signup;
    $('#nameField').hidden = !signup;
    $('#password2Field').hidden = !signup;
    $('#forgotBtn').parentElement.hidden = signup;
  }

  // Show / hide buttons next to password fields.
  function wirePasswordToggles() {
    $$('[data-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.toggle);
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        btn.setAttribute('aria-pressed', String(!showing));
        btn.textContent = t(showing ? 'show' : 'hide');
        btn.dataset.t = showing ? 'show' : 'hide';
        input.focus();
      });
    });
  }

  // ---------- Anti-bot check (Cloudflare Turnstile) ----------
  // Only when a site key is set in config.js. Each token works once, so the
  // widget is reset after every attempt.
  const captcha = { ready: null, ids: {}, needsTap: {} };
  function loadCaptcha() {
    if (!SITE_CONFIG.turnstileSiteKey) return;
    captcha.ready = new Promise((resolve, reject) => {
      window.ocTurnstileLoaded = resolve;
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=ocTurnstileLoaded';
      s.async = true;
      // Blocked by an ad blocker or a bad connection: say so instead of waiting for ever.
      s.onerror = () => reject(new Error('captcha_unavailable'));
      setTimeout(() => reject(new Error('captcha_unavailable')), 15000);
      document.head.appendChild(s);
    }).then(() => {
      ['captchaAuth', 'captchaForgot'].forEach(id => {
        captcha.ids[id] = window.turnstile.render('#' + id, {
          sitekey: SITE_CONFIG.turnstileSiteKey, theme: 'dark', size: 'flexible',
          language: ocLang() === 'bn' ? 'bn' : 'en', 'refresh-expired': 'auto',
          'before-interactive-callback': () => { captcha.needsTap[id] = true; },
          'after-interactive-callback': () => { captcha.needsTap[id] = false; },
        });
      });
      fitCaptcha();
      window.addEventListener('resize', fitCaptcha);
    });
    captcha.ready.catch(() => {});   // reported when the visitor submits a form
  }
  // Cloudflare's check is never narrower than 300px; on a narrow phone it would
  // spill out of the card, so it is shrunk to fit its box (owner, 30 Nov 2026).
  function fitCaptcha() {
    ['captchaAuth', 'captchaForgot'].forEach(id => {
      const box = document.getElementById(id);
      if (!box) return;
      box.style.removeProperty('--cap-scale'); box.classList.remove('is-small');
      const w = box.clientWidth;
      if (w && w < 300) { box.style.setProperty('--cap-scale', (w / 300).toFixed(3)); box.classList.add('is-small'); }
    });
  }
  async function captchaToken(id) {
    if (!captcha.ready) return undefined;
    await captcha.ready;
    // The check often needs a few seconds after the page opens. Wait for it (up to 10 seconds)
    // instead of refusing the press: nothing was sent then, and people waited for an email in vain.
    // When it wants a tap from the visitor, say so at once.
    let tok = window.turnstile.getResponse(captcha.ids[id]);
    for (let i = 0; !tok && !captcha.needsTap[id] && i < 40; i++) {
      await new Promise(r => setTimeout(r, 250));
      tok = window.turnstile.getResponse(captcha.ids[id]);
    }
    if (!tok) throw new Error('captcha_missing');
    return tok;
  }
  function captchaReset(id) { if (captcha.ids[id] !== undefined && window.turnstile) window.turnstile.reset(captcha.ids[id]); }

  // Player code + password: a small server function finds the email, so the
  // page never sees anyone's email (supabase/functions/login-with-code).
  async function loginWithCode(code, password, captchaTok) {
    const res = await ocFetch(SITE_CONFIG.supabaseUrl + '/functions/v1/login-with-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SITE_CONFIG.supabasePublishableKey },
      body: JSON.stringify({ code, password, captchaToken: captchaTok }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 429) throw new Error('too many');
    if (res.status >= 500) throw Object.assign(new Error('server'), { status: res.status });
    if (!res.ok || !body.access_token) throw new Error('invalid');
    const { error } = await db.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
    if (error) throw error;
  }

  function wireAuth() {
    wirePasswordToggles();
    $$('.acct-tab').forEach(b => b.addEventListener('click', () => { msg('authMsg', ''); clearAuthErr(); setAuthMode(b.dataset.tab); }));
    $('#forgotBtn').addEventListener('click', () => { $('#forgotEmail').value = $('#authEmail').value; msg('forgotMsg', ''); show('forgot'); });

    $('#authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (ocIsBusy($('#authSubmit'))) return;
      clearAuthErr();
      const raw = $('#authEmail').value.trim();
      const email = raw.toLowerCase();
      const password = $('#authPassword').value;
      const byCode = authMode === 'login' && !raw.includes('@');
      const fullName = $('#authName').value.trim().replace(/\s+/g, ' ');
      if (authMode === 'signup' && (fullName.length < 2 || !/\p{L}/u.test(fullName))) { $('#authName').focus({ preventScroll: true }); formMsg('authErr', t('errName'), 'error', ['authName']); return; }
      if (byCode && !/^(OC)?-?[A-Z]{1,3}[0-9]{3,6}$/i.test(raw.replace(/\s/g, ''))) { formMsg('authErr', t('errEmailOrCode'), 'error', ['authEmail']); return; }
      if (!byCode && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { formMsg('authErr', t(authMode === 'login' ? 'errEmailOrCode' : 'errEmail'), 'error', ['authEmail']); return; }
      if (password.length < 8) { formMsg('authErr', t(authMode === 'signup' ? 'errPassword' : byCode ? 'errLoginCode' : 'errLogin'), 'error', ['authPassword']); return; }
      if (authMode === 'signup' && password !== $('#authPassword2').value) { formMsg('authErr', t('errPasswordMatch'), 'error', ['authPassword2']); return; }
      const btn = $('#authSubmit');
      ocBusy(btn, true);
      try {
        const captchaTok = await captchaToken('captchaAuth');
        if (authMode === 'signup') {
          const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: PAGE, captchaToken: captchaTok, data: { full_name: fullName.slice(0, 120) } } });
          if (error) throw error;
          // Supabase hides whether an email is taken: an existing account comes back with no identities.
          if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
            setAuthMode('login'); formMsg('authErr', t('errExists'), 'error'); return;
          }
          if (data.session) return;              // email confirmation switched off: already logged in
          $('#checkEmailBody').textContent = t('checkEmailBody', { email });
          show('checkemail');
        } else if (byCode) {
          await loginWithCode(raw, password, captchaTok);
        } else {
          const { error } = await db.auth.signInWithPassword({ email, password, options: { captchaToken: captchaTok } });
          if (error) throw error;
        }
      } catch (err) {
        const m = (err && err.message) || '';
        formMsg('authErr', /captcha_unavailable/.test(m) ? t('errCaptchaLoad') : /captcha/i.test(m) ? t('errCaptcha') : /rate|too many/i.test(m) ? t('errRateLimit') : /email_domain_not_allowed|database error saving new user/i.test(m) ? t('errEmailNotAllowed') : /already registered|exists/i.test(m) ? t('errExists')
          : ocIsDown(err) ? ocErrorMessage(err) : byCode ? t('errLoginCode') : authMode === 'login' ? t('errLogin') : t('genericError'), 'error');
      } finally { ocBusy(btn, false); captchaReset('captchaAuth'); }
    });

    $('#googleBtn').addEventListener('click', async () => {
      const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: PAGE } });
      if (error) formMsg('authErr', t('genericError'), 'error');
    });

    $('#forgotForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('#forgotEmail').value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { formMsg('forgotMsg', t('errEmail'), 'error'); return; }
      // One press, one email: a second email makes the link in the first one stop working.
      const btn = $('#forgotForm button[type="submit"]');
      if (ocIsBusy(btn)) return;
      ocBusy(btn, true);
      msg('forgotMsg', '');
      let error;
      try {
        ({ error } = await db.auth.resetPasswordForEmail(email, { redirectTo: PAGE, captchaToken: await captchaToken('captchaForgot') }));
      } catch (err) { error = err; }
      finally { ocBusy(btn, false); }
      captchaReset('captchaForgot');
      // Same message either way, so nobody can test which emails have accounts.
      const m = (error && error.message) || '';
      formMsg('forgotMsg', /captcha_unavailable/.test(m) ? t('errCaptchaLoad') : /captcha/i.test(m) ? t('errCaptcha') : /rate|too many/i.test(m) ? t('errRateLimit') : ocIsDown(error) ? ocErrorMessage(error) : t('resetSent'),
        /captcha|rate|too many/i.test(m) || ocIsDown(error) ? 'error' : 'ok');
    });

    $('#newpassForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const password = $('#newPassword').value;
      if (password.length < 8) { formMsg('newpassMsg', t('errPassword'), 'error'); return; }
      if (password !== $('#newPassword2').value) { formMsg('newpassMsg', t('errPasswordMatch'), 'error'); return; }
      const btn = $('#newpassForm button[type="submit"]');
      if (ocIsBusy(btn)) return;
      ocBusy(btn, true);
      try {
        const factor = await newpassFactor();
        if (factor) {
          const code = $('#newpassCode').value.replace(/\D/g, '');
          if (code.length !== 6) { formMsg('newpassMsg', t('mfaCheckIntro'), 'error'); $('#newpassCode').focus({ preventScroll: true }); return; }
          const { error: wrong } = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
          if (wrong) {
            formMsg('newpassMsg', /rate|too many/i.test(wrong.message || '') ? t('errRateLimit') : t('mfaWrong'), 'error');
            $('#newpassCode').value = ''; $('#newpassCode').focus({ preventScroll: true });
            return;
          }
          $('#newpassCodeField').hidden = true;   // checked: a second try with another password needs no new code
        }
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
      } catch (error) { formMsg('newpassMsg', ocErrorMessage(error), 'error'); return; }
      finally { ocBusy(btn, false); }
      recovering = false;
      const { data } = await db.auth.getSession();
      user = data.session ? data.session.user : null;
      await route();
      showStatus(t('passwordUpdated'));
    });
  }

  // ---------- Consent ----------
  function legalLink(doc, label) {
    return `<a href="legal.html?doc=${doc}" target="_blank" rel="noopener">${ocEscape(label)}</a>`;
  }
  function renderConsentTexts() {
    $('#cTermsText').innerHTML = ocEscape(t('agreeTerms')).replace('{terms}', legalLink('terms', t('termsLink')));
    $('#cPrivacyText').innerHTML = ocEscape(t('agreePrivacy')).replace('{privacy}', legalLink('privacy', t('privacyLink')));
  }
  function wireConsent() {
    $('#consentBtn').addEventListener('click', async () => {
      if (!($('#cTerms').checked && $('#cPrivacy').checked && $('#cDob').checked)) { formMsg('consentMsg', t('consentNeedAll'), 'error'); return; }
      const btn = $('#consentBtn');
      if (ocIsBusy(btn)) return;
      ocBusy(btn, true);
      const rows = OC_SIGNUP_REQUIRED.map(k => ({
        doc_key: k, doc_version: OC_LEGAL[k], doc_lang: LEGAL_LANG, choice: 'accepted',
        context: 'signup', user_agent: navigator.userAgent.slice(0, 400),
      }));
      const { error } = await db.from('consent_records').insert(rows);
      ocBusy(btn, false);
      if (error) { formMsg('consentMsg', ocErrorMessage(error), 'error'); return; }
      msg('consentMsg', '');
      await route();
    });
  }

  // ---------- Profile form + autosave ----------
  const TEXT_FIELDS = ['legal_name', 'display_name', 'school', 'college', 'instagram', 'emergency_name', 'emergency_relationship',
    'height_cm', 'weight_kg', 'standing_reach_cm', 'vertical_jump_cm', 'playing_since', 'preferred_jersey', 'bio'];
  const PHONE_FIELDS = ['phone', 'emergency_phone'];
  const CHANGE_FIELDS = ['gender', 'language', 'dominant_hand', 'dominant_foot', 'shirt_size'];
  const range = (lo, hi, key) => v => v == null || (/^[0-9]{1,4}$/.test(String(v)) && +v >= lo && +v <= hi) || t(key);
  const RULES = {
    height_cm: range(100, 250, 'errHeight'),
    weight_kg: range(25, 200, 'errWeight'),
    standing_reach_cm: range(120, 350, 'errReach'),
    vertical_jump_cm: range(5, 150, 'errJump'),
    playing_since: v => range(1980, new Date().getFullYear(), 'errSince')(v),
    preferred_jersey: range(0, 99, 'errJersey'),
    instagram: v => !v || /^@?[A-Za-z0-9._]{1,30}$/.test(v) || t('errInstagram'),
    date_of_birth: v => {
      if (!v) return true;
      const d = new Date(v + 'T00:00:00');
      return (d >= new Date('1940-01-01T00:00:00') && d <= new Date()) || t('errDob');
    },
  };
  let pending = {}, timer = null, saving = false;

  function fieldErr(name, text) {
    const el = $(`[data-err="${name}"]`);
    if (el) el.textContent = text || '';
    const input = document.getElementById('f_' + name);
    if (input) input.setAttribute('aria-invalid', text ? 'true' : 'false');
  }

  function queue(name, value, quick) {
    if (typeof value === 'string') { value = value.trim(); if (value === '') value = null; }
    const rule = RULES[name];
    const verdict = rule ? rule(value) : true;
    if (verdict !== true) { fieldErr(name, verdict); return; }
    fieldErr(name, '');
    pending[name] = value;
    clearTimeout(timer);
    timer = setTimeout(flush, quick ? 50 : 700);
    showStatus(t('saving'));
  }

  async function flush() {
    if (saving || !Object.keys(pending).length) return;
    const payload = pending; pending = {}; saving = true;
    const { data, error } = await db.from('profiles').update(payload).eq('id', user.id).select().single();
    saving = false;
    if (error) {
      const keys = Object.keys(payload);
      if (error.code && error.code !== 'PGRST301' && !ocIsDown(error)) {
        // A rule in the database said no: show it next to the field, do not retry.
        keys.forEach(k => fieldErr(k, ocErrorMessage(error)));
        if ('date_of_birth' in payload) { $('#f_date_of_birth').value = profile.date_of_birth || ''; renderDobInfo(); }
        showStatus(ocErrorMessage(error), true);
      } else {
        pending = Object.assign(payload, pending);   // connection problem: keep and retry
        showStatus(t('saveFailed'), true);
        timer = setTimeout(flush, 4000);
      }
      return;
    }
    profile = data;
    renderHome();
    renderDobInfo();
    if (Object.keys(pending).length) flush(); else showStatus(t('saved'));
  }

  let statusTimer = null;
  function showStatus(text, isError) {
    const el = $('#saveStatus');
    el.textContent = text;
    el.classList.toggle('is-error', !!isError);
    el.hidden = false;
    clearTimeout(statusTimer);
    if (!isError && text !== t('saving')) statusTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  window.addEventListener('beforeunload', (e) => {
    if (saving || Object.keys(pending).length) { flush(); e.preventDefault(); e.returnValue = ''; }
  });

  // ---------- Clubs: one box per club, up to five (017) ----------
  const MAX_CLUBS = 5;
  function clubValues() {
    return Array.from(document.querySelectorAll('#clubList input')).map(i => i.value.trim()).filter(Boolean);
  }
  function addClubRow(value, focus) {
    const list = $('#clubList');
    const n = list.children.length;
    const row = document.createElement('div');
    row.className = 'acct-club';
    row.innerHTML = `<input class="acct-input" maxlength="120" id="f_club_${n}" aria-label="${ocEscape(t('clubN', { n: n + 1 }))}" />` +
      `<button type="button" class="acct-club-remove" title="${ocEscape(t('clubRemove'))}" aria-label="${ocEscape(t('clubRemove'))}">` +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    row.querySelector('input').value = value || '';
    list.appendChild(row);
    if (focus) row.querySelector('input').focus();
    syncClubButtons();
  }
  function syncClubButtons() {
    const rows = $('#clubList').children;
    $('#clubAdd').hidden = rows.length >= MAX_CLUBS;
    Array.from(rows).forEach((r, i) => {
      r.querySelector('.acct-club-remove').hidden = rows.length === 1 && !r.querySelector('input').value;
      const input = r.querySelector('input'); input.id = 'f_club_' + i; input.setAttribute('aria-label', t('clubN', { n: i + 1 }));
    });
  }
  function renderClubs(list) {
    $('#clubList').innerHTML = '';
    (list.length ? list : ['']).slice(0, MAX_CLUBS).forEach(v => addClubRow(v, false));
  }
  function saveClubs() { queue('clubs', clubValues()); }

  function wireProfile() {
    $('#clubList').addEventListener('input', () => { syncClubButtons(); saveClubs(); });
    $('#clubList').addEventListener('focusout', () => { if ('clubs' in pending) flush(); });
    $('#clubList').addEventListener('click', (e) => {
      const b = e.target.closest('.acct-club-remove'); if (!b) return;
      const row = b.closest('.acct-club');
      if ($('#clubList').children.length > 1) { row.remove(); } else { row.querySelector('input').value = ''; }
      syncClubButtons(); queue('clubs', clubValues(), true);
      const first = $('#clubList input'); if (first) first.focus();
    });
    $('#clubAdd').addEventListener('click', () => addClubRow('', true));
    TEXT_FIELDS.forEach(name => {
      const el = document.getElementById('f_' + name);
      el.addEventListener('input', () => queue(name, el.value));
      el.addEventListener('blur', () => { if (name in pending) flush(); });
    });
    CHANGE_FIELDS.forEach(name => {
      const el = document.getElementById('f_' + name);
      el.addEventListener('change', () => queue(name, el.value, true));
    });
    // Date of birth: saved only when the player leaves the field (typing a date
    // fires many in-between "changes"), and only after they confirm.
    const dobEl = $('#f_date_of_birth');
    dobEl.addEventListener('blur', saveDob);
    dobEl.addEventListener('change', () => { if (document.activeElement !== dobEl) saveDob(); });
    $('#f_media_feature').addEventListener('change', async (e) => {
      const on = e.target.checked;
      queue('media_feature', on, true);
      await db.from('consent_records').insert({
        doc_key: 'media_feature', doc_version: OC_LEGAL.media_feature, doc_lang: LEGAL_LANG,
        choice: on ? 'accepted' : 'withdrawn', context: 'profile', user_agent: navigator.userAgent.slice(0, 400),
      });
    });
    $('#f_show_sport_stats').addEventListener('change', e => queue('show_sport_stats', e.target.checked, true));
    PHONE_FIELDS.forEach(wirePhone);
    $('#profileForm').addEventListener('submit', e => e.preventDefault());
    $('#copyCode').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(profile.player_code); $('#copyCode').textContent = t('copied'); setTimeout(() => { $('#copyCode').textContent = t('copy'); }, 1500); } catch (e) {}
    });
    wireCodePicker();
    renderPositions();
  }

  // ---------- Choosing a player code ----------
  function initialsOf(name) {
    const i = (name || '').toUpperCase().split(/\s+/).map(w => w.replace(/[^A-Z]/g, '')).filter(Boolean).map(w => w[0]).join('').slice(0, 3);
    return i || 'X';
  }
  function wireCodePicker() {
    let checkTimer = null, lastChecked = '', codeFree = '';
    const prefix = () => 'OC-' + initialsOf(profile.legal_name);
    const left = () => Math.max(0, 2 - (profile.code_changes || 0));
    const status = (text, kind) => { const el = $('#codeStatus'); el.textContent = text; el.className = 'acct-hint' + (kind ? ' is-' + kind : ''); };

    async function check() {
      const digits = $('#codeDigits').value;
      const code = prefix() + digits;
      codeFree = '';
      $$('#codeSuggestions input').forEach(r => { r.checked = r.value === code; });
      if (!/^[0-9]{3,4}$/.test(digits)) { status(digits ? t('codeFormat') : '', digits ? 'bad' : ''); return; }
      if (code === profile.player_code) { status(t('codeCurrent')); return; }
      status(t('codeChecking'));
      lastChecked = code;
      const { data, error } = await db.rpc('player_code_status', { p_code: code });
      if (lastChecked !== code) return;                 // they kept typing
      if (error) { status(t('genericError'), 'bad'); return; }
      if (data === 'ok') { status(t('codeOk', { code }), 'ok'); codeFree = code; }
      else if (data === 'limit') status(t('codeNoChangesLeft'), 'bad');
      else if (data === 'format') status(t('codeFormat'), 'bad');
      else status(t('codeTaken', { code }), 'bad');
    }

    async function open() {
      msg('codeDone', '');
      $('#codePicker').hidden = false; $('#codeChangeWrap').hidden = true;
      msg('codeMsg', '');
      $('#codePrefix').textContent = prefix();
      $('#codeDigits').value = ''; status(''); codeFree = '';
      const none = left() === 0;
      $('#codePickerIntro').textContent = none ? t('codeNoChangesLeft') : t('codeChangesLeft', { n: left() });
      ['#codeSuggestions', '#codeDigits', '#codeSave'].forEach(sel => { $(sel).closest('.acct-field, .acct-chips, button').hidden = none; });
      $('#codeSuggestions').innerHTML = '';
      if (none) return;
      const { data } = await db.rpc('suggest_player_codes');
      $('#codeSuggestions').innerHTML = (data || []).map(c => `
        <label class="acct-chip"><input type="radio" name="codeSug" value="${ocEscape(c)}"><span>${ocEscape(c)}</span></label>`).join('');
      $$('#codeSuggestions input').forEach(r => r.addEventListener('change', () => {
        $('#codeDigits').value = r.value.slice(prefix().length); check();
      }));
    }
    function close() { $('#codePicker').hidden = true; $('#codeChangeWrap').hidden = !profile.player_code; }

    $('#codeChangeBtn').addEventListener('click', open);
    $('#codeCancel').addEventListener('click', close);
    $('#codeDigits').addEventListener('input', e => {
      e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
      clearTimeout(checkTimer); checkTimer = setTimeout(check, 350);
    });
    $('#codeSave').addEventListener('click', async () => {
      const code = prefix() + $('#codeDigits').value;
      const save = $('#codeSave');
      if (ocIsBusy(save)) return;
      if (code !== codeFree) { status(t('codeNeedOk'), 'bad'); $('#codeDigits').focus(); return; }
      if (!confirm(t('codeConfirm', { code, n: left() - 1 }))) return;
      ocBusy(save, true);
      const { data, error } = await db.rpc('choose_player_code', { p_code: code });
      ocBusy(save, false);
      if (error) {
        const m = error.message || '';
        msg('codeMsg', /code_taken/.test(m) ? t('codeTaken', { code }) : /code_limit/.test(m) ? t('codeNoChangesLeft') : t('genericError'), 'error');
        return;
      }
      const { data: fresh } = await db.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (fresh) profile = fresh;
      close(); renderHome();
      msg('codeDone', t('codeSaved', { code: data }), 'ok');
    });
  }

  // ---------- Phone numbers with country codes ----------
  // Saved as international numbers (e.g. +8801711000000); shown in the
  // country's own format. Bangladesh is the default country.
  const LP = window.libphonenumber;
  const DEFAULT_CC = 'BD';
  let countryOptions = null;
  function countryOptionsHtml() {
    if (countryOptions) return countryOptions;
    let names;
    try { names = new Intl.DisplayNames([ocLang() === 'bn' ? 'bn' : 'en'], { type: 'region' }); } catch (e) { names = null; }
    const list = LP.getCountries().map(cc => ({ cc, name: names ? names.of(cc) : cc, code: LP.getCountryCallingCode(cc) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const first = list.filter(c => ['BD', 'IN', 'FI'].includes(c.cc));
    const opt = c => `<option value="${c.cc}" data-full="+${c.code} ${ocEscape(c.name)}" data-short="+${c.code}">+${c.code} ${ocEscape(c.name)}</option>`;
    countryOptions = first.sort((a, b) => (a.cc === 'BD' ? -1 : b.cc === 'BD' ? 1 : 0)).map(opt).join('')
      + '<option disabled>──────────</option>' + list.map(opt).join('');
    return countryOptions;
  }
  // The closed box shows just "+880" so it fits on phones; the open list
  // shows "+880 Bangladesh" so players can find their country.
  function ccShort(sel) {
    Array.from(sel.options).forEach(o => { if (o.dataset.full) o.textContent = o.selected ? o.dataset.short : o.dataset.full; });
  }
  function ccFull(sel) {
    Array.from(sel.options).forEach(o => { if (o.dataset.full) o.textContent = o.dataset.full; });
  }
  function phoneFill(name, value) {
    const sel = document.getElementById('f_' + name + '_cc');
    const input = document.getElementById('f_' + name);
    if (!LP) { input.value = value || ''; return; }
    if (!sel.options.length) sel.innerHTML = countryOptionsHtml();
    const parsed = value ? LP.parsePhoneNumberFromString(value) : null;
    sel.value = (parsed && parsed.country) || sel.value || DEFAULT_CC;
    ccShort(sel);
    input.value = parsed ? parsed.formatNational() : (value || '');
  }
  function phoneRead(name, showErrors) {
    const sel = document.getElementById('f_' + name + '_cc');
    const input = document.getElementById('f_' + name);
    const raw = input.value.trim();
    if (!raw) return { ok: true, value: null };
    if (!LP) return /^\+?[0-9 ()-]{7,20}$/.test(raw) ? { ok: true, value: raw } : { ok: false };
    const parsed = raw.startsWith('+') || raw.startsWith('00')
      ? LP.parsePhoneNumberFromString(raw.replace(/^00/, '+'))
      : LP.parsePhoneNumberFromString(raw, sel.value);
    if (parsed && parsed.country && parsed.country !== sel.value) { sel.value = parsed.country; ccShort(sel); }   // pasted +358… picks Finland
    return parsed && parsed.isValid() ? { ok: true, value: parsed.number } : { ok: false };
  }
  function wirePhone(name) {
    const sel = document.getElementById('f_' + name + '_cc');
    const input = document.getElementById('f_' + name);
    if (LP) sel.innerHTML = countryOptionsHtml(); else sel.hidden = true;
    sel.value = DEFAULT_CC;
    ccShort(sel);
    ['mousedown', 'focus', 'keydown'].forEach(ev => sel.addEventListener(ev, () => ccFull(sel)));
    sel.addEventListener('blur', () => ccShort(sel));
    let t0 = null;
    const attempt = (final) => {
      const r = phoneRead(name);
      if (r.ok) { fieldErr(name, ''); if (r.value !== (profile && profile[name])) queue(name, r.value, final); }
      else if (final) fieldErr(name, t('errPhone'));
    };
    input.addEventListener('input', () => { clearTimeout(t0); t0 = setTimeout(() => attempt(false), 700); });
    input.addEventListener('blur', () => { clearTimeout(t0); attempt(true); });
    sel.addEventListener('change', () => { ccShort(sel); attempt(true); });
  }

  function saveDob() {
    const el = $('#f_date_of_birth');
    const value = el.value || null;
    if (!profile || value === (profile.date_of_birth || null)) return;
    if (!value) { el.value = profile.date_of_birth || ''; return; }   // cannot clear it
    const verdict = RULES.date_of_birth(value);
    if (verdict !== true) { fieldErr('date_of_birth', verdict); return; }
    const pretty = new Date(value + 'T00:00:00').toLocaleDateString(ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const left = 2 - (profile.dob_changes || 0);
    if (profile.date_of_birth && left <= 0) { fieldErr('date_of_birth', t('errDobLimit')); el.value = profile.date_of_birth; return; }
    const question = profile.date_of_birth ? t('dobConfirmChange', { date: pretty }) : t('dobConfirmFirst', { date: pretty });
    if (!window.confirm(question)) { el.value = profile.date_of_birth || ''; return; }
    queue('date_of_birth', value, true);
  }

  function renderDobInfo() {
    const box = $('#dobChanges');
    if (!profile || !profile.date_of_birth || profile.verified_at) { box.textContent = ''; return; }
    const left = 2 - (profile.dob_changes || 0);
    box.textContent = left > 0 ? '' : t('dobNoChangesLeft');   // the limit is not advertised
    $('#f_date_of_birth').disabled = left <= 0;
  }

  // Each sport has its own group on the form (positions plus that sport's
  // details); groups for sports the player does not play are hidden.
  function renderPositions() {
    const current = (profile && profile.positions) || {};
    const mine = (profile && profile.sports && profile.sports.length) ? profile.sports : Object.keys(OC_SPORTS);
    $$('[data-sport-block]').forEach(b => { b.hidden = !mine.includes(b.dataset.sportBlock); });
    Object.keys(OC_SPORTS).forEach(sport => {
      const box = document.getElementById('positions_' + sport);
      if (!box) return;
      // Older positions the player already saved stay visible (ticked) until they untick them.
      const old = ((OC_OLD_POSITIONS[sport] || [])).filter(pos => (current[sport] || []).includes(pos));
      box.innerHTML = OC_SPORTS[sport].concat(old).map(pos => `
        <label class="acct-chip"><input type="checkbox" data-sport="${sport}" value="${pos}" ${(current[sport] || []).includes(pos) ? 'checked' : ''} />
        <span>${ocEscape(ocPositionName(pos))}</span></label>`).join('');
    });
    $$('input[data-sport]').forEach(cb => cb.addEventListener('change', () => {
      // keep positions saved for a sport that is not shown (none are removed by accident)
      const obj = {};
      Object.keys(current).forEach(sp => { if (!mine.includes(sp)) obj[sp] = current[sp]; });
      $$('input[data-sport]:checked').forEach(c => { (obj[c.dataset.sport] = obj[c.dataset.sport] || []).push(c.value); });
      queue('positions', obj, true);
    }));
  }

  function fillForm() {
    TEXT_FIELDS.concat(CHANGE_FIELDS).forEach(name => {
      const el = document.getElementById('f_' + name);
      // never rewrite the box someone is typing in (the page can refresh itself in the background)
      if (el && el !== document.activeElement) el.value = profile[name] == null ? '' : profile[name];
    });
    if (!$('#clubList').contains(document.activeElement)) renderClubs(profile.clubs || []);
    $('#f_language').value = profile.language || 'en';
    $('#f_media_feature').checked = !!profile.media_feature;
    $('#f_show_sport_stats').checked = !!profile.show_sport_stats;
    $('#f_playing_since').max = new Date().getFullYear();
    const locked = !!(profile.verified_at || profile.id_seen_at);
    $('#f_legal_name').disabled = locked;
    $('#f_date_of_birth').disabled = locked;
    $('#f_gender').disabled = locked;          // gender locks with the ID check too (019)
    $('#lockedNote').innerHTML = locked ? `<p class="acct-msg acct-msg-info">${ocEscape(t('lockedNote'))}</p>` : '';
    $('#f_date_of_birth').value = profile.date_of_birth || '';
    PHONE_FIELDS.forEach(n => phoneFill(n, profile[n]));
    fillShirtSizes();
    renderLevel();
    renderMySports();
    renderDobInfo();
    renderPositions();
  }

  // Shirt sizes, Bangladeshi jersey sizing (chest all round, inches).
  const SHIRT = [['XS', 32], ['S', 34], ['M', 36], ['L', 38], ['XL', 40], ['XXL', 42], ['XXXL', 44]];
  function fillShirtSizes() {
    const sel = $('#f_shirt_size');
    const v = (profile && profile.shirt_size) || sel.value || '';
    sel.innerHTML = `<option value="">${ocEscape(t('choose'))}</option>` + SHIRT.map(([size, inch]) =>
      `<option value="${size}">${ocEscape(t('shirtChest', { size, in: inch, cm: Math.round(inch * 2.54) }))}</option>`).join('');
    sel.value = v;
  }

  // ---------- Playing level (owner, 30 Nov 2026; database 019) ----------
  // The level comes from the player's answers (asked once, then locked) and
  // the organisers' level, whichever is higher. The database works it out.
  const LEVELS = { amateur: 'lvlAmateur', district: 'lvlDistrict', not_allowed: 'lvlNotAllowed' };
  let myLevel = null;
  async function loadMyLevel() {
    const { data, error } = await db.rpc('my_level');
    myLevel = error ? null : (data || null);
    return myLevel;
  }
  function renderLevel() {
    const pcard = $('#playerCard'); if (pcard) pcard.dataset.level = myLevel ? t(LEVELS[myLevel]) : '';
    document.dispatchEvent(new CustomEvent('oc:card'));
    const answered = !!(profile && profile.lvl_answered_at);
    $('#levelValue').textContent = myLevel ? t(LEVELS[myLevel]) : t('levelNotSet');
    $('#levelHint').textContent = answered ? t('lvLocked') : (isYoung(profile && profile.date_of_birth) ? t('errUnder13Save') : '');
    $('#levelAnswer').hidden = answered || isYoung(profile && profile.date_of_birth);
  }
  function wireLevel() {
    $('#levelAnswer').addEventListener('click', () => { fillLevelForm(); show('level'); });
  }
  const LV_QUESTIONS = [
    { k: 'national', q: 'lvQNational', opts: [['false', 'lvNo'], ['true', 'lvYes']] },
    { k: 'league', q: 'lvQLeague', opts: [['none', 'lvNo'], ['second', 'lvLeagueSecond'], ['first', 'lvLeagueFirst'], ['premier', 'lvLeaguePremier']] },
    { k: 'service', q: 'lvQService', opts: [['false', 'lvNo'], ['true', 'lvYes']] },
    { k: 'district', q: 'lvQDistrict', opts: [['false', 'lvNo'], ['true', 'lvYes']] },
    { k: 'bksp', q: 'lvQBksp', opts: [['never', 'lvNo'], ['current', 'lvBkspCurrent'], ['former', 'lvBkspFormer']] },
    { k: 'abroad', q: 'lvQAbroad', opts: [['false', 'lvNo'], ['true', 'lvYes']] },
    { k: 'former', q: 'lvQFormer', opts: [['false', 'lvNo'], ['true', 'lvYes']] },
  ];
  function lvErr(k, text) { const el = document.querySelector('[data-lverr="' + k + '"]'); errMark(el, text); }
  function fillLevelForm() {
    const box = $('#lvQuestions');
    const keep = {};
    $$('input[type=radio]', box).forEach(r => { if (r.checked) keep[r.name] = r.value; });
    box.innerHTML = LV_QUESTIONS.map(q => `
      <fieldset class="lv-q">
        <legend>${ocEscape(t(q.q))}</legend>
        <div class="acct-chips">${q.opts.map(([v, key]) => `<label class="acct-chip"><input type="radio" name="lv_${q.k}" value="${v}"${keep['lv_' + q.k] === v ? ' checked' : ''} /><span>${ocEscape(t(key))}</span></label>`).join('')}</div>
        <span class="acct-err" data-lverr="${q.k}"></span>
      </fieldset>`).join('');
    linkHelp(box);
    $('#lvLeftOn').max = new Date().toISOString().slice(0, 10);
    $('#lvLeftWrap').hidden = keep.lv_former !== 'true';
    $('#lvForm').hidden = false; $('#lvResult').hidden = true;
    msg('lvMsg', '');
  }
  function levelMeaning(lvl) {
    if (lvl === 'amateur') return t('lvMeanAmateur');
    if (lvl === 'district') return t('lvMeanDistrict') + (profile.lvl_bksp === 'current' ? ' ' + t('lvMeanBksp') : '');
    return t('lvMeanNotAllowed');
  }
  function wireLevelForm() {
    $('#lvForm').addEventListener('change', (e) => {
      if (e.target.name === 'lv_former') $('#lvLeftWrap').hidden = e.target.value !== 'true';
      if (e.target.name) lvErr(e.target.name.replace(/^lv_/, ''), '');
      if (e.target.id === 'lvPromise') lvErr('promise', '');
      if (e.target.id === 'lvLeftOn') lvErr('left', '');
    });
    $('#lvForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#lvBtn');
      if (ocIsBusy(btn)) return;
      const v = {}; let first = null;
      LV_QUESTIONS.forEach(q => {
        const r = $(`input[name="lv_${q.k}"]:checked`);
        if (r) v[q.k] = r.value; else { lvErr(q.k, t('lvNeedAll')); if (!first) first = $(`input[name="lv_${q.k}"]`); }
      });
      const left = $('#lvLeftOn').value;
      if (v.former === 'true' && !left) { lvErr('left', t('lvNeedDate')); if (!first) first = $('#lvLeftOn'); }
      if (!$('#lvPromise').checked) { lvErr('promise', t('lvNeedPromise')); if (!first) first = $('#lvPromise'); }
      if (first) { first.focus(); msg('lvMsg', t('reqFix'), 'error'); return; }
      ocBusy(btn, true);
      const { data, error } = await db.rpc('answer_level_questions', {
        p_national: v.national === 'true', p_league: v.league, p_service: v.service === 'true', p_abroad: v.abroad === 'true',
        p_district: v.district === 'true', p_bksp: v.bksp, p_left_on: v.former === 'true' ? left : null, p_true: true });
      ocBusy(btn, false);
      if (error) { msg('lvMsg', ocErrorMessage(error), 'error'); return; }
      myLevel = data || null;
      const fresh = await db.from('profiles').select('*').eq('id', user.id).single();
      if (!fresh.error && fresh.data) profile = fresh.data;
      $('#lvForm').hidden = true; $('#lvResult').hidden = false;
      $('#lvResultTitle').textContent = t('lvResultTitle', { level: t(LEVELS[myLevel] || 'levelNotSet') });
      $('#lvResultMean').textContent = levelMeaning(myLevel);
      $('#lvResult').classList.toggle('is-notallowed', myLevel === 'not_allowed');
      $('#lvContinue').focus();
    });
    $('#lvContinue').addEventListener('click', () => route());
  }

  // ---------- Played before: seasons, teams, awards (database 019) ----------
  let HIST = null, myHistory = [], myAwards = [];
  const AWARD_KEYS = { mvp: 'awMvp', spiker: 'awSpiker', setter: 'awSetter', receiver: 'awReceiver' };
  async function loadHistoryLists() {
    if (HIST) return HIST;
    const [se, te, aw] = await Promise.all([
      db.from('history_seasons').select('*').order('starts_on'),
      db.from('history_teams').select('*'),
      db.from('history_awards').select('*')]);
    if (se.error || te.error || aw.error) return null;
    HIST = { seasons: se.data || [], teams: te.data || [], awards: aw.data || [] };
    return HIST;
  }
  async function loadMyStory() {
    const [h, a] = await Promise.all([
      db.from('player_history').select('*').eq('player_id', user.id),
      db.from('player_awards').select('*').eq('player_id', user.id)]);
    myHistory = h.error ? [] : (h.data || []);
    myAwards = a.error ? [] : (a.data || []);
  }
  function seasonTitle(s) { return t('hiSeasonName', { sport: t(s.sport === 'futsal' ? 'sport_football' : 'sport_volleyball'), n: s.number }); }
  function seasonWhen(s) {
    const f = d => new Date(d + 'T00:00:00').toLocaleDateString(ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    return s.starts_on === s.ends_on ? f(s.starts_on) : f(s.starts_on) + ' – ' + f(s.ends_on);
  }
  function renderNotSure() {
    $('#hiNotSure').innerHTML = ocEscape(t('hiNotSure')).replace('@obsidian.volleyball', '<a href="https://www.instagram.com/obsidian.volleyball/" rel="noopener" target="_blank">@obsidian.volleyball</a>')
      .replace('@obsidian.futsal', '<a href="https://www.instagram.com/obsidian.futsal/" rel="noopener" target="_blank">@obsidian.futsal</a>')
      .replace('obsidiancup.official@gmail.com', '<a href="mailto:obsidiancup.official@gmail.com">obsidiancup.official@gmail.com</a>');
  }
  function renderSeasonPicker() {
    const box = $('#hiSeasons');
    const done = new Set(myHistory.filter(h => h.status !== 'waiting').map(h => h.season_key + '|' + h.category));
    box.innerHTML = HIST.seasons.slice().reverse().map(s => {
      const cats = [...new Set(HIST.teams.filter(x => x.season_key === s.key).map(x => x.category))];
      const mine = myHistory.find(h => h.season_key === s.key && h.status === 'waiting');
      const locked = cats.length && cats.every(c => done.has(s.key + '|' + c));
      return `<div class="hi-season${mine ? ' is-on' : ''}" data-season="${s.key}">
        <label class="hi-season-head"><input type="checkbox" data-hi-tick${mine ? ' checked' : ''}${locked ? ' disabled' : ''} />
          <span><strong>${ocEscape(seasonTitle(s))}</strong> <span class="hi-season-name">${ocEscape(s.name)}</span>
          <span class="hi-season-when">${ocEscape(seasonWhen(s))} · ${ocEscape(s.venue || '')}</span>${locked ? `<span class="hi-season-when">${ocEscape(t('hiAlready'))}</span>` : ''}</span></label>
        <div class="hi-season-body"${mine ? '' : ' hidden'}>
          <div class="acct-row">
            <div class="acct-field"><label for="hiCat-${s.key}">${ocEscape(t('hiCategory'))}</label>
              <select id="hiCat-${s.key}" class="acct-select" data-hi-cat>${cats.length > 1 ? `<option value="">${ocEscape(t('choose'))}</option>` : ''}${cats.map(c => `<option${mine && mine.category === c ? ' selected' : ''}>${ocEscape(c)}</option>`).join('')}</select></div>
            <div class="acct-field"><label for="hiTeamSel-${s.key}">${ocEscape(t('hiTeam'))}</label><select id="hiTeamSel-${s.key}" class="acct-select" data-hi-team></select></div>
          </div>
          <div class="acct-field" data-hi-otherwrap hidden><label for="hiOther-${s.key}">${ocEscape(t('hiTeamName'))}</label><input id="hiOther-${s.key}" class="acct-input" data-hi-other maxlength="60" /></div>
          <div class="acct-field"><label for="hiAwardSel-${s.key}">${ocEscape(t('hiAward'))}</label><select id="hiAwardSel-${s.key}" class="acct-select" data-hi-award></select></div>
          <span class="acct-err" data-hi-err></span>
        </div></div>`;
    }).join('');
    $$('.hi-season', box).forEach(row => fillSeasonRow(row));
  }
  function fillSeasonRow(row) {
    const key = row.dataset.season, cat = $('[data-hi-cat]', row).value;
    const mine = myHistory.find(h => h.season_key === key && h.category === cat && h.status === 'waiting');
    const teams = HIST.teams.filter(x => x.season_key === key && x.category === cat).map(x => x.name).sort((a, b) => a.localeCompare(b));
    const tsel = $('[data-hi-team]', row);
    const listed = mine && teams.some(n => n.toLowerCase() === mine.team_name.toLowerCase());
    tsel.innerHTML = `<option value="">${ocEscape(t('choose'))}</option>` + teams.map(n => `<option${listed && mine.team_name.toLowerCase() === n.toLowerCase() ? ' selected' : ''}>${ocEscape(n)}</option>`).join('') +
      `<option value="__other"${mine && !listed ? ' selected' : ''}>${ocEscape(t('hiTeamOther'))}</option>`;
    $('[data-hi-otherwrap]', row).hidden = tsel.value !== '__other';
    if (mine && !listed) $('[data-hi-other]', row).value = mine.team_name;
    const awards = HIST.awards.filter(a => a.season_key === key && a.category === cat);
    const myA = mine && myAwards.find(a => a.season_key === key && a.category === cat && a.status === 'waiting');
    const asel = $('[data-hi-award]', row);
    asel.innerHTML = `<option value="">${ocEscape(t('hiAwardNone'))}</option>` + awards.map(a => `<option value="${a.award}"${myA && myA.award === a.award ? ' selected' : ''}>${ocEscape(t(AWARD_KEYS[a.award]))}</option>`).join('');
    asel.closest('.acct-field').hidden = !awards.length;
  }
  let hiLaterThisVisit = false;
  async function openHistory(direct) {
    renderNotSure();
    msg('hiMsg', '');
    const lists = await loadHistoryLists();
    if (!lists) { msg('hiMsg', t('genericError'), 'error'); }
    await loadMyStory();
    $('#hiAsk').hidden = !!direct;
    $('#hiPickWrap').hidden = !direct;
    if (direct && HIST) renderSeasonPicker();
    show('history');
  }
  function wireHistory() {
    $('#hiYes').addEventListener('click', () => { $('#hiAsk').hidden = true; $('#hiPickWrap').hidden = false; if (HIST) renderSeasonPicker(); });
    $('#hiNo').addEventListener('click', async () => {
      const b = $('#hiNo'); if (ocIsBusy(b)) return;
      ocBusy(b, true);
      const { error } = await db.rpc('set_played_before', { p_played: false });
      ocBusy(b, false);
      if (error) { msg('hiMsg', ocErrorMessage(error), 'error'); return; }
      profile.played_before = false;
      route();
    });
    $('#hiLater').addEventListener('click', () => { hiLaterThisVisit = true; route(); });
    $('#hiSeasons').addEventListener('change', (e) => {
      const row = e.target.closest('.hi-season'); if (!row) return;
      if (e.target.matches('[data-hi-tick]')) { row.classList.toggle('is-on', e.target.checked); $('.hi-season-body', row).hidden = !e.target.checked; }
      if (e.target.matches('[data-hi-cat]')) fillSeasonRow(row);
      if (e.target.matches('[data-hi-team]')) $('[data-hi-otherwrap]', row).hidden = e.target.value !== '__other';
      $('[data-hi-err]', row).textContent = '';
    });
    $('#hiSend').addEventListener('click', async () => {
      const btn = $('#hiSend'); if (ocIsBusy(btn)) return;
      const rows = $$('.hi-season', $('#hiSeasons')).filter(r => $('[data-hi-tick]', r).checked && !$('[data-hi-tick]', r).disabled);
      if (!rows.length) { msg('hiMsg', t('hiNeedSeason'), 'error'); return; }
      const picks = []; let first = null;
      rows.forEach(r => {
        const s = HIST.seasons.find(x => x.key === r.dataset.season);
        const cat = $('[data-hi-cat]', r).value, tv = $('[data-hi-team]', r).value;
        const team = tv === '__other' ? $('[data-hi-other]', r).value.trim() : tv;
        if (!cat || !team || team.length < 2) { $('[data-hi-err]', r).textContent = t('hiNeedTeam', { season: seasonTitle(s) }); if (!first) first = $(!cat ? '[data-hi-cat]' : (tv === '__other' ? '[data-hi-other]' : '[data-hi-team]'), r); return; }
        picks.push({ season: s.key, cat, team, award: $('[data-hi-award]', r).value });
      });
      if (first) { first.focus(); msg('hiMsg', t('reqFix'), 'error'); return; }
      ocBusy(btn, true);
      let err = null;
      for (const p of picks) {
        const r1 = await db.rpc('claim_season', { p_season: p.season, p_category: p.cat, p_team: p.team });
        if (r1.error) { err = r1.error; break; }
        // a waiting award that is no longer chosen is taken back
        for (const a of myAwards.filter(a => a.season_key === p.season && a.category === p.cat && a.status === 'waiting' && a.award !== p.award)) {
          await db.rpc('withdraw_claim', { p_kind: 'award', p_id: a.id });
        }
        if (p.award) { const r2 = await db.rpc('claim_award', { p_season: p.season, p_category: p.cat, p_award: p.award }); if (r2.error) { err = r2.error; break; } }
      }
      ocBusy(btn, false);
      if (err) { msg('hiMsg', ocErrorMessage(err), 'error'); return; }
      profile.played_before = true;
      await loadMyStory();
      msg('appMsg', t('hiSent'), 'ok');
      route();
    });
    $('#storyAdd').addEventListener('click', () => openHistory(true));
    $('#storyList').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-withdraw]'); if (!b || ocIsBusy(b)) return;
      ocBusy(b, true);
      const { error } = await db.rpc('withdraw_claim', { p_kind: b.dataset.kind, p_id: b.dataset.withdraw });
      ocBusy(b, false);
      if (error) { msg('storyMsg', ocErrorMessage(error), 'error'); return; }
      await loadMyStory(); renderStory();
    });
  }
  function renderStory() {
    const card = $('#storyCard'); if (!card) return;
    const young = isYoung(profile.date_of_birth);
    card.hidden = young;
    if (young) return;
    const st = s => `<span class="story-st story-st-${s}">${ocEscape(t(s === 'approved' ? 'stApproved' : s === 'rejected' ? 'stRejected' : 'stWaiting'))}</span>`;
    const seasons = HIST ? HIST.seasons : [];
    const rows = myHistory.slice().sort((a, b) => {
      const sa = seasons.find(x => x.key === a.season_key), sb = seasons.find(x => x.key === b.season_key);
      return (sb ? sb.starts_on : '').localeCompare(sa ? sa.starts_on : '');
    });
    $('#storyList').innerHTML = rows.map(h => {
      const s = seasons.find(x => x.key === h.season_key);
      const champ = HIST && HIST.teams.find(x => x.season_key === h.season_key && x.category === h.category && x.name.toLowerCase() === h.team_name.toLowerCase());
      const res = champ && champ.result ? ` · ${ocEscape(t(champ.result === 'champion' ? 'gChampionsShort' : 'gRunnersUpShort'))}` : '';
      const aw = myAwards.filter(a => a.season_key === h.season_key && a.category === h.category);
      return `<li class="story-item">
        <div class="story-main"><strong>${ocEscape(s ? seasonTitle(s) : h.season_key)}</strong>
          <span class="story-sub">${ocEscape(h.team_name)} · ${ocEscape(h.category)}${h.status === 'approved' ? res : ''}</span>
          ${aw.map(a => `<span class="story-award">${ocEscape(t(AWARD_KEYS[a.award]))} ${st(a.status)}${a.status === 'waiting' ? ` <button class="acct-link" type="button" data-kind="award" data-withdraw="${a.id}">${ocEscape(t('storyRemove'))}</button>` : ''}</span>`).join('')}
        </div>
        <div class="story-side">${st(h.status)}${h.status === 'waiting' ? `<button class="acct-link" type="button" data-kind="season" data-withdraw="${h.id}">${ocEscape(t('storyRemove'))}</button>` : ''}</div>
      </li>`;
    }).join('');
    $('#storyEmpty').textContent = rows.length ? '' : t(profile.played_before === false ? 'storyFirst' : 'storyEmpty');
    renderTrophies(seasons);
  }

  // ---------- Honours (titles and awards) (owner, 30 Nov 2026) ----------
  // Only approved seasons and awards count; nothing is invented.
  function renderTrophies(seasons) {
    const ok = myHistory.filter(h => h.status === 'approved');
    const items = [];
    ok.forEach(h => {
      const s = seasons.find(x => x.key === h.season_key);
      const team = HIST && HIST.teams.find(x => x.season_key === h.season_key && x.category === h.category && x.name.toLowerCase() === h.team_name.toLowerCase());
      if (team && team.result) items.push({ kind: team.result, title: h.team_name,
        season: s ? seasonTitle(s) : '', line: h.category, when: s ? s.starts_on : '' });
    });
    myAwards.filter(a => a.status === 'approved').forEach(a => {
      const s = seasons.find(x => x.key === a.season_key);
      items.push({ kind: 'award', title: t(AWARD_KEYS[a.award]),
        season: s ? seasonTitle(s) : '', line: a.category, when: s ? s.starts_on : '' });
    });
    items.sort((a, b) => b.when.localeCompare(a.when));
    // Like a club's honours list: a big number, what it is, and where it came from.
    const groups = [['trTitles', items.filter(i => i.kind === 'champion')], ['trRunnersUp', items.filter(i => i.kind === 'runner_up')],
                    ['trAwards', items.filter(i => i.kind === 'award')]].filter(g => g[1].length);
    const nb = n => { const v = String(n); return ocLang() === 'bn' ? v.replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]) : v; };
    $('#trophyShelf').innerHTML = groups.map(([key, list]) => `<li class="honour">
      <b class="honour-n">${nb(list.length)}</b>
      <div class="honour-body"><strong class="honour-title">${ocEscape(t(key))}</strong>
        <ul class="honour-list">${list.map(i => `<li><span class="honour-what">${ocEscape(i.title)}</span> <span class="honour-where">${ocEscape(i.season)} · ${ocEscape(i.line)}</span></li>`).join('')}</ul></div>
      </li>`).join('');
    $('#trophyShelf').hidden = !items.length;
    $('#trophyEmpty').textContent = items.length ? '' : t('trEmpty');
    const card = $('#playerCard');
    if (card) {
      card.dataset.seasons = String(ok.length);
      // for "Save my card" (account-card.js): approved honours only
      card.dataset.honours = JSON.stringify(items.slice(0, 4).map(i => (i.kind === 'champion' ? t('trChampion') + ': ' : i.kind === 'runner_up' ? t('trRunnerUp') + ': ' : '') + i.title + ' · ' + i.season));
      card.dataset.og = ok.some(h => h.season_key === 'vb-s1') ? '1' : '';
    }
    document.dispatchEvent(new CustomEvent('oc:story'));
  }

  // ---------- ID check (database 019) ----------
  const ID_TYPES = { nid: 'idNid', passport: 'idPassport', student_id: 'idStudent', birth_certificate: 'idBirth' };
  let idSub = null;
  let parent = null, parentReady = false;   // under 18: the tick and the parent's email (032)
  const asksParent = () => { const a = ocAge(profile.date_of_birth); return a !== null && a >= 13 && a < 18; };
  async function loadIdSubmission() {
    const { data, error } = await db.from('id_submissions').select('id_type, submitted_at').eq('player_id', user.id).maybeSingle();
    idSub = (!error && data && !Array.isArray(data) && data.submitted_at) ? data : null;
    parent = null; parentReady = false;
    if (asksParent()) {
      const r = await db.from('parent_notices').select('parent_email, refused_at').eq('player_id', user.id).order('id', { ascending: false }).limit(1).maybeSingle();
      parentReady = !r.error;          // false while the database does not have 032 yet
      parent = (!r.error && r.data && r.data.parent_email) ? r.data : null;
    }
  }
  function idErr(k, text) { const el = document.querySelector('[data-iderr="' + k + '"]'); errMark(el, text); }
  function renderIdCard() {
    const card = $('#idCard'); if (!card) return;
    const pc = document.querySelector('.pp-photo-card');
    if (pc && card.previousElementSibling !== pc) pc.after(card);
    const p = profile, age = ocAge(p.date_of_birth);
    const state = $('#idState'), form = $('#idForm');
    let text = '', kind = 'info', showForm = false;
    const seen = !!p.id_seen_at && !p.verified_at && age < 18;   // the ID was already seen, only the parent step is left (038)
    if (p.verified_at && p.id_seen_at) { text = t('idSeenPlayer') + (p.avatar_version ? '' : ' ' + t('idSeenPlayerPhoto')); kind = 'ok'; }
    else if (p.verified_at) { text = t('idDone', { type: t(ID_TYPES[p.id_type] || 'idChecked') }); kind = 'ok'; }
    else if (!p.date_of_birth) text = t('idNeedDob');
    else if (age < 13 && !p.guardian_consent_at) text = t('under13');
    else if (asksParent() && !parentReady && !p.guardian_consent_at) text = t('idUnder18');
    else if (asksParent() && parent && parent.refused_at) text = t('paRefused');
    else if (seen) { text = t('idSeenPlayerParent') + (p.avatar_version ? '' : ' ' + t('idSeenPlayerPhoto')); showForm = parentReady; }
    else if (!p.avatar_version) text = t('idNeedPhoto');
    else if (idSub) text = t('idWaiting', { date: new Date(idSub.submitted_at).toLocaleDateString(ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long' }) });
    else showForm = true;
    state.innerHTML = text ? `<p class="acct-msg acct-msg-${kind === 'ok' ? 'ok' : 'info'}">${ocEscape(text)}</p>` : '';
    if (p.id_redo_at && !p.verified_at && !idSub) state.innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('idRedo') + (p.id_redo_why ? ' ' + t('idWhy_' + p.id_redo_why) : ''))}</p>` + state.innerHTML;   // 040
    if (idSub && !p.verified_at) state.innerHTML += `<p><button class="acct-link" type="button" id="idResend">${ocEscape(t('idResend'))}</button></p>`;
    form.hidden = !showForm;
    $('#idParent').hidden = !(asksParent() && parentReady);
    $('#idPhotoPart').hidden = seen;
    $('#idSend').textContent = t(seen ? 'idParentSend' : 'idSend');
    if (parent && !$('#paEmail').value) { $('#paEmail').value = parent.parent_email; $('#paTick').checked = true; }
    const r = $('#idResend'); if (r) r.addEventListener('click', () => { form.hidden = false; r.parentNode.remove(); });
    idTypeView();
  }
  function idTypeView() {
    const bc = $('#idType').value === 'birth_certificate';
    $('#idFile2Wrap').hidden = !bc;
  }
  // Older phones have no createImageBitmap: an ordinary picture element does the same job.
  function readImage(file) {
    if (window.createImageBitmap) return createImageBitmap(file);
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('not_image')); };
      img.src = url;
    });
  }
  async function shrinkId(file) {
    // Readable but small: longest side 1600 px, WebP (about 300 KB).
    const img = await readImage(file).catch(() => null);
    if (!img) throw new Error('not_image');
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    // iPhones cannot make WebP and quietly hand back a huge PNG, which the store refuses: JPEG there.
    const make = (type, q) => new Promise(res => c.toBlob(res, type, q));
    let blob = await make('image/webp', 0.85);
    if (!blob || blob.type !== 'image/webp') blob = await make('image/jpeg', 0.85);
    if (blob && blob.size > 1400000) blob = await make('image/jpeg', 0.6);   // the store takes up to 1.5 MB
    if (!blob) throw new Error('not_image');
    return blob;
  }
  function wireIdCard() {
    $('#idType').addEventListener('change', () => { idErr('type', ''); idTypeView(); });
    $('#paTick').addEventListener('change', () => idErr('paTick', ''));
    $('#paEmail').addEventListener('input', () => idErr('paEmail', ''));
    ['idFile1', 'idFile2'].forEach((id, i) => $('#' + id).addEventListener('change', () => idErr('file' + (i + 1), '')));
    $('#idForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#idSend'); if (ocIsBusy(btn)) return;
      const type = $('#idType').value;
      const f1 = $('#idFile1').files[0], f2 = $('#idFile2').files[0];
      let first = null; const bad = (k, text, el) => { idErr(k, text); if (!first) first = el; };
      const paEmail = $('#paEmail').value.trim().toLowerCase(), withParent = asksParent() && parentReady;
      if (withParent) {
        if (!$('#paTick').checked) bad('paTick', t('paErrTick'), $('#paTick'));
        if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(paEmail)) bad('paEmail', t('paErrEmail'), $('#paEmail'));
        else if (paEmail === (profile.email || user.email || '').toLowerCase()) bad('paEmail', t('paErrOwn'), $('#paEmail'));
      }
      const seen = $('#idPhotoPart').hidden;
      if (!seen && !type) bad('type', t('idErrType'), $('#idType'));
      if (!seen && !f1) bad('file1', t('idErrFile'), $('#idFile1'));
      if (!seen && type === 'birth_certificate' && !f2) bad('file2', t('idErrFile'), $('#idFile2'));
      if (first) { first.focus(); msg('idMsg', t('reqFix'), 'error'); return; }
      ocBusy(btn, true);
      try {
        if (withParent) {   // first: the database takes an ID from an under-18 only after this
          const r = await db.rpc('parent_agrees', { p_email: paEmail });
          if (r.error) throw r.error;
          parent = { parent_email: paEmail, refused_at: null };
          profile.guardian_consent_at = profile.guardian_consent_at || new Date().toISOString();
        }
        if (seen) {   // the database verifies the player with the parent's yes (038)
          const me = await db.from('profiles').select().eq('id', user.id).single();
          if (me.data) profile = me.data;
          msg('idMsg', ''); fillForm(); renderIdCard(); renderHome();
          showStatus(t('saved'));
          return;
        }
        const files = [[f1, 'id-1.webp']].concat(type === 'birth_certificate' ? [[f2, 'id-2.webp']] : []);
        for (const [f, name] of files) {
          const blob = await shrinkId(f);
          const up = await db.storage.from('id-docs').upload(user.id + '/' + name, blob, { upsert: true, contentType: blob.type, cacheControl: '0' });
          if (up.error) throw up.error;
        }
        const { error } = await db.rpc('send_id_for_check', { p_type: type, p_number: '', p_photos: files.length });
        if (error) throw error;
        idSub = { id_type: type, submitted_at: new Date().toISOString() };
        $('#idForm').reset();
        msg('idMsg', '');
        renderIdCard();
        showStatus(t('idSent'));
      } catch (err) {
        msg('idMsg', err && err.message === 'not_image' ? t('photoNotImage') : ocErrorMessage(err), 'error');
      } finally { ocBusy(btn, false); }
    });
  }

  // Sports the player plays: shown as chips, with a button to add the other one.
  function sportName(sp) { return t('sport_' + sp); }
  function renderMySports() {
    const box = $('#mySports');
    const mine = (profile && profile.sports) || [];
    const others = Object.keys(OC_SPORTS).filter(sp => !mine.includes(sp));
    box.innerHTML = mine.map(sp => `<span class="acct-sportchip">${ocEscape(sportName(sp))}</span>`).join('') +
      others.map(sp => `<button type="button" class="acct-btn acct-btn-ghost acct-btn-small" data-add-sport="${sp}">${ocEscape(t('sportsAdd', { sport: sportName(sp) }))}</button>`).join('');
    $$('[data-add-sport]', box).forEach(b => b.addEventListener('click', async () => {
      if (ocIsBusy(b)) return;
      ocBusy(b, true);
      const next = mine.concat(b.dataset.addSport);
      const { data, error } = await db.from('profiles').update({ sports: next }).eq('id', user.id).select().single();
      ocBusy(b, false);
      if (error) { fieldErr('sports', ocErrorMessage(error)); return; }
      profile = data;
      renderMySports(); renderPositions(); renderHome();
      showStatus(t('saved'));
    }));
  }

  function wireSportsPick() {
    const boxes = () => $$('[data-pick-sport]');
    $('#sportsBtn').addEventListener('click', async () => {
      const chosen = boxes().filter(b => b.checked).map(b => b.value);
      if (!chosen.length) { msg('sportsMsg', t('sportsPickNeed'), 'error'); return; }
      if (ocIsBusy($('#sportsBtn'))) return;
      ocBusy($('#sportsBtn'), true);
      const { data, error } = await db.from('profiles').update({ sports: chosen }).eq('id', user.id).select().single();
      ocBusy($('#sportsBtn'), false);
      if (error) { msg('sportsMsg', ocErrorMessage(error), 'error'); return; }
      profile = data;
      await route();
    });
    boxes().forEach(b => b.addEventListener('change', () => msg('sportsMsg', '')));
  }

  // ---------- Required details (owner, 30 Nov 2026) ----------
  // The account opens only once organisers have what they need: full name,
  // date of birth, gender, phone, and school or
  // college/university. Players under 13 without a parent's consent cannot
  // save the last four (the database refuses), so they give only the first three.
  function isYoung(dob) {
    const age = ocAge(dob);
    return age !== null && age < 13 && !profile.guardian_consent_at;
  }
  function needsRequired() {
    const p = profile;
    if (!(p.legal_name || '').trim() || !p.date_of_birth || !p.gender) return true;
    if (needsParentOk(p.date_of_birth)) return true;
    if (isYoung(p.date_of_birth)) return false;
    return !p.phone || !((p.school || '').trim() || (p.college || '').trim());
  }
  // Under 18: the player ticks "my parent or guardian agrees" (029, owner 17 Dec 2026).
  // Only once the column exists, so the form keeps working before 029 is run.
  function needsParentOk(dob) {
    const age = ocAge(dob);
    return !!profile && 'parent_ok_at' in profile && !profile.parent_ok_at && age !== null && age < 18;
  }
  function reqErr(name, text) {
    const el = document.querySelector('[data-rerr="' + name + '"]');
    errMark(el, text);
  }
  function reqYoungView() {
    const young = isYoung($('#r_dob').value || null);
    $('#reqMore').hidden = young;
    $('#reqU13Note').innerHTML = young ? `<p class="acct-msg acct-msg-info">${ocEscape(t('reqU13'))}</p>` : '';
    $('#reqParentWrap').hidden = !needsParentOk($('#r_dob').value || null);
  }
  function fillRequired() {
    const p = profile;
    $('#r_name').value = p.legal_name || '';
    $('#r_dob').value = p.date_of_birth || '';
    $('#r_dob').max = new Date().toISOString().slice(0, 10);
    $('#r_gender').value = p.gender || '';
    $('#r_school').value = p.school || p.school_club || '';
    $('#r_college').value = p.college || '';
    if (LP && !$('#f_rphone_cc').options.length) {
      const sel = $('#f_rphone_cc');
      sel.innerHTML = countryOptionsHtml(); sel.value = DEFAULT_CC; ccShort(sel);
      ['mousedown', 'focus', 'keydown'].forEach(ev => sel.addEventListener(ev, () => ccFull(sel)));
      sel.addEventListener('blur', () => ccShort(sel));
    } else if (!LP) { $('#f_rphone_cc').hidden = true; }
    phoneFill('rphone', p.phone);
    $('#r_parent').checked = false;
    ['name', 'dob', 'gender', 'phone', 'study', 'parent'].forEach(k => reqErr(k, ''));
    msg('reqMsg', '');
    reqYoungView();
  }
  function wireRequired() {
    $('#r_dob').addEventListener('change', reqYoungView);
    ['r_name', 'r_gender', 'f_rphone'].forEach(id => $('#' + id).addEventListener('input', () => reqErr({ r_name: 'name', r_gender: 'gender', f_rphone: 'phone' }[id], '')));
    ['r_school', 'r_college'].forEach(id => $('#' + id).addEventListener('input', () => reqErr('study', '')));
    $('#r_parent').addEventListener('change', () => reqErr('parent', ''));
    $('#reqForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#reqBtn');
      if (ocIsBusy(btn)) return;
      const name = $('#r_name').value.trim().replace(/\s+/g, ' ');
      const dob = $('#r_dob').value;
      const gender = $('#r_gender').value;
      let first = null, bad = (k, text, el) => { reqErr(k, text); if (!first) first = el; };
      if (!name) bad('name', t('reqNeed'), $('#r_name'));
      const d = dob ? new Date(dob + 'T00:00:00') : null;
      if (!d || isNaN(d) || d < new Date('1940-01-01T00:00:00') || d > new Date()) bad('dob', t('errDob'), $('#r_dob'));
      if (!gender) bad('gender', t('reqNeed'), $('#r_gender'));
      const payload = { legal_name: name, gender };
      if (ocLang() === 'bn' && profile.language !== 'bn') payload.language = 'bn';   // signed up in Bangla: emails in Bangla too
      if (dob !== profile.date_of_birth) payload.date_of_birth = dob;
      if (!isYoung(dob || null)) {
        const ph = phoneRead('rphone');
        if (!$('#f_rphone').value.trim()) bad('phone', t('reqNeed'), $('#f_rphone'));
        else if (!ph.ok) bad('phone', t('errPhone'), $('#f_rphone'));
        else payload.phone = ph.value;
        const school = $('#r_school').value.trim(), college = $('#r_college').value.trim();
        if (!school && !college) bad('study', t('reqStudyNeed'), $('#r_school'));
        payload.school = school || null; payload.college = college || null;
      }
      if (needsParentOk(dob || null)) {
        if (!$('#r_parent').checked) bad('parent', t('reqParentNeed'), $('#r_parent'));
        else payload.parent_ok_at = new Date().toISOString();   // the database stores its own time
      }
      if (first) { first.focus(); msg('reqMsg', t('reqFix'), 'error'); return; }
      ocBusy(btn, true);
      const { data, error } = await db.from('profiles').update(payload).eq('id', user.id).select().single();
      ocBusy(btn, false);
      if (error) { msg('reqMsg', ocErrorMessage(error), 'error'); return; }
      profile = data;
      await route();
    });
  }

  // ---------- Home: welcome, code, checklist ----------
  function renderHome() {
    window.ocProfileDob = profile.date_of_birth || '';   // for the full-screen ID card (account-card.js)
    const name = profile.display_name || (profile.legal_name || '').split(/\s+/)[0];
    $('#welcomeTitle').textContent = name ? t('welcome', { name }) : t('welcomeNoName');

    $('#codeValue').textContent = profile.player_code || '—';
    $('#copyCode').hidden = !profile.player_code;
    $('#codePending').textContent = t(profile.player_code ? 'codeLoginTip' : 'codePending');
    $('#codeChangeWrap').hidden = !profile.player_code || !$('#codePicker').hidden;

    const age = ocAge(profile.date_of_birth);
    const under13 = age !== null && age < 13 && !profile.guardian_consent_at;
    $('#extended').hidden = under13;
    $('#ageNote').innerHTML = under13
      ? `<p class="acct-msg acct-msg-info">${ocEscape(t('under13'))}</p>`
      : (age !== null && age < 18 && !profile.guardian_consent_at ? `<p class="acct-msg acct-msg-info">${ocEscape(t('under18'))}</p>` : '');

    const basics = !!(profile.legal_name && profile.date_of_birth && profile.gender);
    const gaps = [[!profile.legal_name, 'missingName'], [!profile.date_of_birth, 'missingDob'], [!profile.gender, 'missingGender']]
      .filter(g => g[0]).map(g => t(g[1]));
    $('#unfinishedCard').hidden = basics;
    if (!basics) {
      const list = gaps.length > 1 ? gaps.slice(0, -1).join(', ') + ' ' + t('and') + ' ' + gaps[gaps.length - 1] : gaps[0];
      $('#unfinishedBody').textContent = t('unfinishedBody', { missing: list });
    }
    const contact = !!(profile.phone && profile.emergency_name && profile.emergency_relationship && profile.emergency_phone);
    const plays = (profile.sports || []);
    const sports = !!(profile.height_cm && profile.lvl_answered_at &&
      (!plays.includes('volleyball') || profile.dominant_hand) &&
      (!plays.includes('football') || profile.dominant_foot));
    const items = [
      { key: 'checkConsent', state: 'done' },
      { key: 'checkBasics', go: 'x-basics', state: basics ? 'done' : 'todo' },
      { key: 'checkContact', go: 'x-contact', state: under13 ? 'soon' : (contact ? 'done' : 'todo') },
      { key: 'checkSports', go: 'x-sports', state: under13 ? 'soon' : (sports ? 'done' : 'todo') },
    ];

    const actionable = items.filter(i => i.state !== 'soon');
    const done = actionable.filter(i => i.state === 'done').length;
    $('#progressBar').style.width = Math.round(done / actionable.length * 100) + '%';
    $('#progressText').textContent = t('progress', { done, total: actionable.length });
    renderCard(age);
    const later = [['laterTeam', 'laterTeamWhy'], ['laterAgreement', 'laterAgreementWhy']];
    if (age === null || (age >= 13 && age < 18 && !profile.guardian_consent_at)) later.push(['laterGuardian', 'laterGuardianWhy']);
    later.push(['laterId', 'laterIdWhy']);
    $('#laterList').innerHTML = later.map(([a, b]) => `<li><strong>${/^later(Team|Id|Guardian)$/.test(a) ? `<a class="acct-link" href="#${a === 'laterTeam' ? 'team' : 'profile'}">${ocEscape(t(a))}</a>` : ocEscape(t(a))}</strong><span>${ocEscape(t(b))}</span></li>`).join('');
    $('#checklist').innerHTML = items.map(i => `
      <li><span class="acct-dot ${i.state === 'done' ? 'is-done' : i.state === 'soon' ? 'is-soon' : ''}" aria-hidden="true">✓</span>
      <span>${i.state === 'todo' && i.go ? `<a class="acct-link" href="#${i.go}">${ocEscape(t(i.key))}</a>` : ocEscape(t(i.key))}</span>
      <span class="acct-tag">${ocEscape(t(i.state === 'done' ? 'done' : i.state === 'soon' ? 'soon' : 'todo'))}</span></li>`).join('');
    const allDone = done === actionable.length;
    let dismissed = false;
    try { dismissed = localStorage.getItem('oc_checklist_ok_' + user.id) === '1'; } catch (e) { /* private mode */ }
    $('#checklistDone').hidden = !allDone;
    $('#checklistCard').hidden = allDone && dismissed;
  }

  // ---------- Live player card ----------
  // Shown to organisers on the player's own phone when needed. The moving logo,
  // today's colour ring and the ticking clock make a screenshot easy to spot.
  let teamsCache = null, teamsLoaded = false;
  function renderCard(age) {
    const p = profile;
    $('#pcName').textContent = p.display_name || p.legal_name || t('welcomeNoName');
    $('#pcCode').textContent = p.player_code || '';
    $('#pcJersey').hidden = p.preferred_jersey == null;
    $('#pcJersey').textContent = p.preferred_jersey == null ? '' : t('cardJersey', { n: p.preferred_jersey });
    $('#pcJersey').title = t('jersey');
    // for the card's corner (account-card.js): jersey number, first position, height, sport
    {
      const card = $('#playerCard'), sp0 = ((p.sports && p.sports[0]) || Object.keys(p.positions || {})[0] || 'volleyball');
      const pos0 = (((p.positions || {})[sp0] || [])[0]);
      card.dataset.jersey = p.preferred_jersey == null ? '' : String(p.preferred_jersey);
      card.dataset.position = pos0 ? ocPositionName(pos0) : '';
      card.dataset.positionKey = pos0 || '';
      card.dataset.sport = sp0;
      card.dataset.height = p.height_cm ? p.height_cm + ' cm' : '';
      card.dataset.verified = p.verified_at ? '1' : '';
      card.dataset.joined = p.created_at || '';   // Founding player badge
      document.dispatchEvent(new CustomEvent('oc:card'));
    }
    $('#pcDob').textContent = p.date_of_birth
      ? new Date(p.date_of_birth + 'T00:00:00').toLocaleDateString(ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
      : '—';
    const idb = $('#pcId');
    idb.textContent = t(p.verified_at ? 'cardIdOk' : 'cardIdNo');
    idb.className = 'acct-badge ' + (p.verified_at ? 'is-ok' : 'is-wait');

    // General details first, then one block per sport the player plays.
    const side = v => v ? t('side' + v[0].toUpperCase() + v.slice(1)) : null;
    const dl = list => list.filter(x => x[1] != null).map(([k, v]) => `<div><dt>${ocEscape(t(k))}</dt><dd>${ocEscape(String(v))}</dd></div>`).join('');
    const general = [
      ['cardHeight', p.height_cm ? p.height_cm + ' cm' : null],
      ['cardLevel', myLevel ? t(LEVELS[myLevel]) : null],
      ['cardSince', p.playing_since || null],
    ];
    $('#pcStats').innerHTML = dl(general);
    const mine = (p.sports && p.sports.length) ? p.sports : Object.keys(p.positions || {});
    const extra = {
      volleyball: [['cardHand', side(p.dominant_hand)], ['cardReach', p.standing_reach_cm ? p.standing_reach_cm + ' cm' : null], ['cardJump', p.vertical_jump_cm ? p.vertical_jump_cm + ' cm' : null]],
      football: [['cardFoot', side(p.dominant_foot)]],
    };
    let filled = general.some(x => x[1] != null);
    $('#pcSports').innerHTML = Object.keys(OC_SPORTS).filter(sp => mine.includes(sp)).map(sp => {
      const pos = ((p.positions || {})[sp] || []).map(ocPositionName).join(', ');
      const facts = dl(extra[sp] || []);
      if (pos || facts) filled = true;
      return `<div class="acct-pc-sport"><p class="acct-pc-sub">${ocEscape(t('sport_' + sp))}</p>` +
        (pos ? `<p class="acct-pc-pos">${ocEscape(pos)}</p>` : '') +
        (facts ? `<dl class="acct-pc-stats">${facts}</dl>` : '') +
        (pos || facts ? '' : `<p class="acct-muted">${ocEscape(t('sportNoFacts'))} <a class="acct-link" href="#x-sports">${ocEscape(t('sportAdd'))}</a></p>`) + '</div>';
    }).join('');
    $('#pcEmpty').hidden = filled;
    $('#playerCard').hidden = age !== null && age < 13 && !p.guardian_consent_at;
    bindCardOnce();
    renderPhoto();
    renderTeams();
    renderLive();
  }

  // The moving logo, daily colour and clock only show while an organiser has
  // the live card switched on (organiser page, for event days).
  let liveOn = null;
  async function renderLive() {
    if (liveOn === null) {
      const { data } = await db.from('site_settings').select('on_off').eq('key', 'live_card').maybeSingle();
      liveOn = !!(data && data.on_off);
    }
    $('#liveBox').hidden = !liveOn;
    $('#liveHint').hidden = !liveOn;
    $('#playerCard').classList.toggle('is-live', liveOn);
    if (liveOn) startLiveClock();
    else if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  }

  async function renderTeams() {
    if (!teamsLoaded) {
      const { data, error } = await db.rpc('my_card');
      teamsCache = error ? [] : (data || []);
      teamsLoaded = true;
    }
    const box = $('#pcTeams');
    box.innerHTML = teamsCache.length
      ? '<ul class="acct-pc-teams">' + teamsCache.map(x =>
          `<li><strong>${ocEscape(x.team)}</strong><span>${ocEscape(x.event)} · ${ocEscape(x.category)}${x.jersey != null ? ' · #' + ocEscape(String(x.jersey)) : ''}</span>` +
          (x.status === 'approved' ? '' : `<span class="acct-tag">${ocEscape(t('cardWaiting'))}</span>`) + '</li>').join('') + '</ul>'
      : `<p class="acct-muted">${ocEscape(t('cardNoTournament'))}</p><p><a class="acct-link" href="#team">${ocEscape(t('cardGoTeam'))}</a></p>`;
  }

  let clockTimer = null;
  function startLiveClock() {
    const tick = () => {
      const now = new Date();
      const bn = ocLang() === 'bn';
      $('#liveClock').textContent = now.toLocaleTimeString(bn ? 'bn-BD' : 'en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Dhaka' });
      $('#liveClock').setAttribute('datetime', now.toISOString());
      const c = ocCardColour(now);
      $('#liveDate').textContent = now.toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Dhaka' }) + ' · ' + t('cardTodayColour', { colour: c.name });
      $('#liveMark').style.setProperty('--live', c.hex);
      $('#playerCard').style.setProperty('--live', c.hex);
    };
    tick();
    if (!clockTimer) clockTimer = setInterval(tick, 1000);
  }

  // ---------- Profile photo (private: only the player and organisers) ----------
  const photoPath = () => user.id + '/avatar.webp';
  let photoUrl = null, photoShownVersion = -1;

  function initials() {
    const n = (profile.display_name || profile.legal_name || '').trim();
    return n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }

  async function renderPhoto() {
    const v = profile.avatar_version || 0;
    $('#pcInitials').textContent = initials();
    $('#photoAddLabel').textContent = t(v ? 'photoChange' : 'photoAdd');
    $('#photoRemove').hidden = !v || !!profile.verified_at;   // after the ID check the face stays (019)
    if (!profile.photo_ok && v) msg('photoMsg', t('photoWaiting'), 'info');
    else if (!v && profile.photo_redo_at) msg('photoMsg', t('photoRedo'), 'error');
    const mayAdd = !!profile.date_of_birth && (ocAge(profile.date_of_birth) >= 13 || !!profile.guardian_consent_at);
    $('#photoCtl').hidden = !mayAdd;
    if (!v) { $('#pcImg').hidden = true; photoShownVersion = 0; return; }
    if (v === photoShownVersion) return;
    // Download through the API (the page's security policy allows that), then show it as a local copy.
    const { data, error } = await db.storage.from('avatars').download(photoPath());
    if (error || !data) { $('#pcImg').hidden = true; return; }
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(data);
    $('#pcImg').src = photoUrl;
    $('#pcImg').hidden = false;
    photoShownVersion = v;
  }

  // Square crop from the middle, 512 x 512, WebP (JPEG where the browser cannot make WebP).
  async function shrinkPhoto(file) {
    const bmp = await readImage(file);
    const side = Math.min(bmp.width, bmp.height);
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 512, 512);
    if (bmp.close) bmp.close();
    const make = (type) => new Promise(res => c.toBlob(res, type, 0.85));
    let blob = await make('image/webp');
    if (!blob || blob.type !== 'image/webp') blob = await make('image/jpeg');
    return blob;
  }

  // After the ID check the photo is locked; asking for a new one takes the
  // approval away until an organiser looks at the new photo (019).
  let photoUnlock = null;
  function photoLocked() { return !!(profile && profile.verified_at && profile.photo_ok); }
  async function savePhoto(file) {
    if (!file) return;
    if (photoUnlock) { const r = await photoUnlock; photoUnlock = null; if (r.error) { msg('photoMsg', ocErrorMessage(r.error), 'error'); return; } profile.photo_ok = false; }
    if (!/^image\//.test(file.type)) { msg('photoMsg', t('photoNotImage'), 'error'); return; }
    msg('photoMsg', t('photoSaving'), 'info');
    try {
      const blob = await shrinkPhoto(file);
      const up = await db.storage.from('avatars').upload(photoPath(), blob, { upsert: true, contentType: blob.type, cacheControl: '0' });
      if (up.error) throw up.error;
      const next = (profile.avatar_version || 0) + 1;
      const { data, error } = await db.from('profiles').update({ avatar_version: next }).eq('id', user.id).select('*').single();
      if (error) throw error;
      profile = data;
      await renderPhoto();
      renderIdCard();   // the ID form opens once there is a photo
      msg('photoMsg', t('photoSaved'), 'ok');
    } catch (e) {
      msg('photoMsg', /guardian_required_under_13|row-level/.test(String(e && e.message)) ? t('errUnder13Save') : ocIsDown(e) ? ocErrorMessage(e) : t('photoError'), 'error');
    }
    $('#photoInput').value = '';
  }

  async function removePhoto() {
    if (!window.confirm(t('photoRemoveConfirm'))) return;
    const rm = await db.storage.from('avatars').remove([photoPath()]);
    if (rm.error) { msg('photoMsg', t('photoError'), 'error'); return; }
    const { data, error } = await db.from('profiles').update({ avatar_version: 0 }).eq('id', user.id).select('*').single();
    if (!error && data) profile = data;
    await renderPhoto();
    renderIdCard();
    msg('photoMsg', t('photoRemoved'), 'ok');
  }

  let cardBound = false;
  function bindCardOnce() {
    if (cardBound) return;
    cardBound = true;
    $('#photoInput').addEventListener('change', e => savePhoto(e.target.files && e.target.files[0]));
    $('#photoAddLabel').addEventListener('click', (e) => {
      if (!photoLocked()) return;
      e.preventDefault();
      if (!window.confirm(t('photoLockedAsk'))) return;
      photoUnlock = db.rpc('request_photo_change');
      $('#photoInput').click();
    });
    $('#photoRemove').addEventListener('click', removePhoto);
    $('#unfinishedGo').addEventListener('click', () => {
      const first = ['#f_legal_name', '#f_date_of_birth', '#f_gender'].map(q => $(q)).find(el => el && !el.value);
      const target = first || $('#profileForm');
      target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      if (first) setTimeout(() => first.focus({ preventScroll: true }), 300);
    });
    $('#checklistOk').addEventListener('click', () => {
      try { localStorage.setItem('oc_checklist_ok_' + user.id, '1'); } catch (e) { /* private mode */ }
      $('#checklistCard').hidden = true;
    });
  }
})();
