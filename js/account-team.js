// My account → Team (owner, 30 Nov 2026; database 026). Start a team, join with
// the team link, manage the squad, pay by bKash with the transaction ID. Every
// rule is checked by the database; this page only shows the result.
(function () {
  'use strict';
  function $(q, r) { return (r || document).querySelector(q); }
  function esc(s) { return typeof ocEscape === 'function' ? ocEscape(s == null ? '' : String(s)) : String(s == null ? '' : s); }
  function T(k, v) { return typeof t === 'function' ? t(k, v) : k; }
  var db, box, busy = false, myId = null;
  // The code from a team link is kept for a week, in every tab: a new player signs up
  // first, and the confirmation email opens a new tab without the link's address.
  var JOIN_KEY = 'oc_join_code', JOIN_DAYS = 7;
  function joinSave(code) { try { localStorage.setItem(JOIN_KEY, JSON.stringify({ code: code, at: Date.now() })); } catch (e) { /* private mode */ } }
  function joinRead() {
    try {
      var j = JSON.parse(localStorage.getItem(JOIN_KEY) || 'null');
      return j && Date.now() - j.at < JOIN_DAYS * 864e5 ? String(j.code) : '';
    } catch (e) { return ''; }
  }
  function joinForget() {
    try { localStorage.removeItem(JOIN_KEY); } catch (e) { /* private mode */ }
    history.replaceState(null, '', location.pathname + '#team');
  }
  function joinFromAddress() { return (new URLSearchParams(location.search).get('join') || '').trim().toUpperCase().slice(0, 20); }
  if (joinFromAddress()) joinSave(joinFromAddress());   // before anyone logs in
  window.ocHasTeamInvite = function () { return !!(joinFromAddress() || joinRead()); };   // account.js says so on the log-in screen
  window.ocTeamInvite = function () { return joinFromAddress() || joinRead(); };
  var STATUS = { forming: 'tmStForming', submitted: 'tmStSubmitted', confirmed: 'tmStConfirmed', waitlist: 'tmStWaitlist', withdrawn: 'tmStWithdrawn' };
  var READY = { not_paid: 'tmRdNotPaid', too_few_players: 'tmRdTooFew', players_not_ready: 'tmRdPlayers' };
  var WHY = { gender: 'tmWhyGender', too_old: 'tmWhyTooOld', too_young: 'tmWhyTooYoung', level: 'tmWhyLevel', level_not_allowed: 'tmWhyNotAllowed',
              bksp: 'tmWhyBksp', banned: 'tmWhyBanned', level_missing: 'tmWhyLevelMissing', profile_incomplete: 'tmWhyProfile',
              guardian_required: 'tmWhyGuardian', id_not_checked: 'tmWhyId', photo_not_approved: 'tmWhyPhoto' };

  function errText(e) {
    var m = String((e && (e.message || '')) + ' ' + ((e && e.hint) || ''));
    if (/not_eligible_guardian_required/.test(m)) return T('errUnder13Save');   // joining or starting a team: only under 13
    var w = m.match(/not_eligible_([a-z_]+)/); if (w && WHY[w[1]]) return T(WHY[w[1]]);
    var map = { registration_closed: 'tmErrClosed', already_in_team: 'tmErrAlready', team_name_taken: 'tmErrNameTaken', team_name_required: 'tmErrName',
                txid_invalid: 'tmErrTxid', txid_used: 'tmErrTxidUsed', pay_time_over: 'tmErrPayOver', no_price: 'tmErrNoPrice', withdraw_paid: 'tmErrWithdrawPaid', team_locked: 'tmErrLocked',
                player_not_ready: 'tmErrNotReady', squad_at_minimum: 'tmErrMinimum', coach_name: 'tmErrCoach', no_request: 'tmErrNoRequest', payment_waiting: 'tmErrPayWaiting', squad_full: 'tmErrSquadFull',
                join_code_invalid: 'tmErrJoinCode', team_not_payable: 'tmErrNotPayable', last4_invalid: 'tmErrLast4', captain_cannot_leave: 'tmErrCaptainLeave' };
    for (var k in map) if (m.indexOf(k) >= 0) return T(map[k]);
    return typeof ocErrorMessage === 'function' ? ocErrorMessage(e) : T('genericError');
  }
  function say(where, text, kind) {
    var el = $(where, box); if (el) el.innerHTML = text ? '<p class="acct-msg acct-msg-' + (kind || 'error') + '">' + esc(text) + '</p>' : '';
  }
  function date(d, withTime) {
    if (!d) return '';
    var o = withTime ? { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true } : { day: 'numeric', month: 'long', year: 'numeric' };
    if (withTime && typeof ocLang === 'function' && ocLang() === 'bn') {   // "২ জানু, সকাল ৯:২৬", the same parts of the day as the emails
      var x = new Date(d), h = x.getHours();
      return x.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' }) + ', ' + (h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত') + ' ' +
        num(h % 12 || 12) + ':' + (num(100 + x.getMinutes())).slice(1);
    }
    return new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleString(typeof ocLang === 'function' && ocLang() === 'bn' ? 'bn-BD' : 'en-GB', o);
  }
  function num(n) { return typeof ocLang === 'function' && ocLang() === 'bn' ? Number(n).toLocaleString('bn-BD') : String(n); }
  function money(n) { return n == null ? '—' : '৳' + Number(n).toLocaleString(typeof ocLang === 'function' && ocLang() === 'bn' ? 'bn-BD' : 'en-IN'); }

  async function render() {
    if (!box || !db) return;
    if (!myId) { var ses = await db.auth.getSession(); myId = ses && ses.data && ses.data.session && ses.data.session.user ? ses.data.session.user.id : null; }
    var join = joinFromAddress() || joinRead();
    var res = await Promise.all([db.rpc('my_teams'), db.rpc('open_categories'), db.rpc('my_team_terms'), db.from('teams').select('id, coach_name')]);
    if (res[0].error || res[1].error) { var bad = res[0].error || res[1].error, down = typeof ocIsDown === 'function' && ocIsDown(bad);
      box.innerHTML = '<p class="acct-msg acct-msg-' + (down ? 'error' : 'info') + '">' + esc(down ? ocErrorMessage(bad) : T('tmNotReady')) + '</p>'; return; }
    var mine = res[0].data || [], open = res[1].data || [];
    // vice captain and late charge (034); without them the rest still works
    (res[2].data || []).forEach(function (x) { mine.forEach(function (m) { if (m.team_id === x.team_id) m.terms = x; }); });
    (res[3].data || []).forEach(function (x) { mine.forEach(function (m) { if (m.team_id === x.id) m.coach = x.coach_name || ''; }); });   // 036
    var html = '';
    if (join) {
      var info = await db.rpc('team_by_code', { p_join_code: join });
      var tm = info.data && info.data[0];
      // already in this team, or already asked: the team card below says so
      if (tm && mine.some(function (m) { return m.status !== 'withdrawn' && m.team_name === tm.team_name && m.event_name === tm.event_name && m.category === tm.category; })) { joinForget(); join = ''; }
    }
    if (join) {
      html += '<section class="acct-card tm-join"><h2>' + esc(T('tmJoinTitle')) + '</h2>' +
        (tm ? '<p class="tm-join-name"><strong>' + esc(tm.team_name) + '</strong> · ' + esc(tm.event_name) + ' · ' + esc(tm.category) + '</p>' +
              '<div class="tm-actions"><button class="acct-btn" type="button" data-tm="join" data-code="' + esc(join) + '">' + esc(T('tmJoinBtn')) + '</button>' +
              '<button class="acct-btn acct-btn-ghost" type="button" data-tm="join-cancel">' + esc(T('cancel')) + '</button></div>'
            : '<p class="acct-muted">' + esc(T('tmErrJoinCode')) + '</p><button class="acct-btn acct-btn-ghost" type="button" data-tm="join-cancel">' + esc(T('adminClose')) + '</button>') +
        '<div class="tm-msg" id="tmJoinMsg"></div></section>';
    }
    for (var i = 0; i < mine.length; i++) html += await teamCard(mine[i]);
    // a category the player already has a team in is not offered again
    open = open.filter(function (c) { return !mine.some(function (m) { return m.status !== 'withdrawn' && m.event_name === c.event_name && m.category === c.category; }); });
    if (open.length) {
      html += '<section class="acct-card tm-start"><h2>' + esc(T('tmStartTitle')) + '</h2><p class="acct-muted">' + esc(T('tmStartIntro')) + '</p>' +
        '<form id="tmStartForm" novalidate><div class="acct-field"><label for="tmCat">' + esc(T('tmCategory')) + '</label><select class="acct-select" id="tmCat">' +
        '<option value="">' + esc(T('choose')) + '</option>' + open.map(function (c) {
          return '<option value="' + c.category_id + '">' + esc(c.event_name + ' · ' + c.category + ' · ' + money(c.price) +
            (c.places_left === 0 ? ' · ' + T('tmWaitlistOnly') : c.places_left === 1 ? ' · ' + T('tmPlaceLeft') : c.places_left != null ? ' · ' + T('tmPlacesLeft', { n: num(c.places_left) }) : '')) + '</option>';
        }).join('') + '</select></div>' +
        '<div class="acct-field"><label for="tmName">' + esc(T('tmTeamName')) + '</label><input class="acct-input" id="tmName" maxlength="40" autocomplete="off" /></div>' +
        '<div class="tm-msg" id="tmStartMsg"></div><button class="acct-btn" type="submit">' + esc(T('tmStartBtn')) + '</button></form></section>';
    }
    if (!mine.length && !open.length) {
      html += '<section class="acct-card acctx-team"><span class="acctx-art acctx-art-set" aria-hidden="true"></span><p class="acctx-badge">' + esc(T('teamBadge')) +
        '</p><h2>' + esc(T('tmClosedTitle')) + '</h2><p class="acctx-lead">' + esc(T('tmClosedLead')) + '</p>' +
        '<ol class="acctx-steps"><li>' + esc(T('tmHow1')) + '</li><li>' + esc(T('tmHow2')) + '</li><li>' + esc(T('tmHow3')) + '</li></ol>' +
        '<a class="acct-btn acct-btn-small" href="/pages/register.html">' + esc(T('tmHowLink')) + '</a></section>';
    }
    box.innerHTML = html;
  }

  // the bKash number and the team code are typed into another app: copy them instead
  function copyBtn(text, label) {
    return text ? ' <button class="acct-btn acct-btn-ghost acct-btn-small tm-copy" type="button" data-tm="copy" data-copy="' + esc(text) + '" aria-label="' + esc(T(label)) + '">' + esc(T('tmCopy')) + '</button>' : '';
  }
  async function copy(b) {
    var ok = true;
    try { await navigator.clipboard.writeText(b.dataset.copy); }
    catch (e) {   // some browsers inside other apps do not allow it
      var i = document.createElement('textarea'); i.value = b.dataset.copy; i.style.position = 'fixed'; i.style.opacity = '0';
      document.body.appendChild(i); i.select(); try { ok = document.execCommand('copy'); } catch (x) { ok = false; } i.remove(); b.focus();
    }
    if (!ok) return;
    var live = $('[data-copied]', b.closest('.tm-pay')); if (live) live.textContent = T('copied');
    b.textContent = T('copied'); setTimeout(function () { b.textContent = T('tmCopy'); if (live) live.textContent = ''; }, 2000);
  }
  function payBy(m) {
    var x = m.terms || {}, v = { when: date(m.slot_held_until, true), last: date(x.pay_until, true), fee: money(x.late_fee_per_day), charge: money(x.late_charge) };
    if (x.late_charge) return T('tmLate', v);
    return T(x.late_fee_per_day && x.pay_until > m.slot_held_until ? 'tmPayByLate' : 'tmPayBy', v);
  }
  async function teamCard(m) {
    // the time to pay ran out: say so, instead of the team just disappearing (034)
    if (m.status === 'withdrawn') return '<section class="acct-card tm-team" data-team="' + m.team_id + '"><div class="tm-head"><div><p class="tm-kicker">' + esc(m.event_name + ' · ' + m.category) +
      '</p><h2>' + esc(m.team_name) + '</h2></div><span class="tm-st tm-st-withdrawn">' + esc(T(STATUS.withdrawn)) + '</span></div><p class="tm-need">' + esc(T('tmReleased')) + '</p></section>';
    var roster = (await db.rpc('team_roster', { p_team: m.team_id })).data || [];
    var link = m.join_code ? location.origin + '/pages/account.html?join=' + m.join_code : '';
    var st = '<span class="tm-st tm-st-' + m.status + '">' + esc(T(STATUS[m.status] || 'tmStForming')) + '</span>';
    var h = '<section class="acct-card tm-team" data-team="' + m.team_id + '">' +
      '<div class="tm-head"><div><p class="tm-kicker">' + esc(m.event_name + ' · ' + m.category) + '</p><h2>' + esc(m.team_name) + '</h2></div>' + st + '</div>';
    if (m.my_status === 'requested') h += '<p class="acct-msg acct-msg-info">' + esc(T('tmWaitingCaptain')) + '</p>';
    // what is still missing
    var need = m.status === 'confirmed' ? T('tmAllSet') : m.status === 'waitlist' ? T('tmWaitlistNote') : T(READY[m.ready_problem] || (m.paid_at ? 'tmRdSoon' : 'tmRdNotPaid'), { min: num(m.min_players) });
    var unpaid = !m.paid_at && m.status !== 'confirmed' && m.status !== 'waitlist', sent = m.payment_status === 'waiting';
    if (unpaid && !m.is_captain) need = sent ? T('tmPayWaiting') : T('tmRdCaptainPays');
    if (!(unpaid && m.is_captain && sent)) h += '<p class="tm-need">' + esc(need) + '</p>';   // the payment box already says it was sent
    if (m.slot_held_until && unpaid && !sent) h += '<p class="tm-deadline">' + esc(payBy(m)) + '</p>';
    // squad: a confirmed team can still change players until the lists lock, 5 days before (035)
    var open = m.status !== 'confirmed' || !m.starts_on || new Date().toISOString().slice(0, 10) < new Date(Date.parse(m.starts_on) - 5 * 864e5).toISOString().slice(0, 10);
    var vice = m.terms && m.terms.vice_id;
    h += '<h3 class="tm-sub">' + esc(T('tmSquad', { n: num(m.players), max: num(m.max_players) })) + '</h3><ul class="tm-roster">' + roster.map(function (r) {
      var prob = r.problem ? '<span class="tm-prob">' + esc(T(WHY[r.problem] || 'tmWhyProfile')) + '</span>' : (r.status === 'approved' && (m.is_captain || r.player_id === myId) ? '<span class="tm-ok">' + esc(T('tmPlayerOk')) + '</span>' : '');
      var btns = '';
      if (m.is_captain && r.status === 'requested') btns = '<button class="acct-btn acct-btn-small" type="button" data-tm="accept" data-p="' + r.player_id + '">' + esc(T('tmAccept')) + '</button><button class="acct-link" type="button" data-tm="decline" data-p="' + r.player_id + '">' + esc(T('tmDecline')) + '</button>';
      else if (m.is_captain && r.status === 'approved' && r.player_id !== myId && open) btns = '<button class="acct-link" type="button" data-tm="remove" data-p="' + r.player_id + '">' + esc(T('tmRemove')) + '</button>';
      if (m.is_captain && m.terms && r.status === 'approved' && r.player_id !== myId) btns = '<button class="acct-link" type="button" data-tm="vice" data-p="' + (r.player_id === vice ? '' : r.player_id) + '">' + esc(T(r.player_id === vice ? 'tmUnVice' : 'tmMakeVice')) + '</button>' + btns;
      return '<li><div><strong>' + esc(r.name) + '</strong> <span class="tm-code">' + esc(r.player_code || '') + '</span>' + (r.status === 'requested' ? ' <span class="tm-st tm-st-forming">' + esc(T('tmRequested')) + '</span>' : '') + (r.player_id === vice ? ' <span class="tm-st">' + esc(T('tmVice')) + '</span>' : '') + '<br>' + prob + '</div><div class="tm-btns">' + btns + '</div></li>';
    }).join('') + '</ul>';
    if (m.is_captain && m.terms && !roster.some(function (r) { return r.player_id === vice; }) && m.players > 1) h += '<p class="acct-hint">' + esc(T('tmViceHint')) + '</p>';
    // the coach: only a name, not a player
    if (m.is_captain && open && m.coach != null) h += '<form class="tm-coach" data-team="' + m.team_id + '" novalidate><label for="coach-' + m.team_id + '">' + esc(T('tmCoachLabel')) + '</label><div class="tm-linkrow"><input class="acct-input" id="coach-' + m.team_id + '" name="coach" maxlength="60" autocomplete="off" value="' + esc(m.coach) + '" />' +
      '<button class="acct-btn acct-btn-ghost acct-btn-small" type="submit">' + esc(T('tmCoachSave')) + '</button></div><p class="acct-hint">' + esc(T('tmCoachHint')) + '</p></form>';
    else if (m.coach && m.my_status === 'approved') h += '<p class="acct-muted">' + esc(T('tmCoach')) + ': ' + esc(m.coach) + '</p>';
    if (m.is_captain && open && m.status === 'confirmed') h += '<p class="acct-hint">' + esc(T('tmSwapHint')) + '</p>';
    if (m.is_captain && link && open) {
      h += '<div class="tm-link"><label for="link-' + m.team_id + '">' + esc(T('tmLinkLabel')) + '</label><div class="tm-linkrow"><input class="acct-input" id="link-' + m.team_id + '" readonly value="' + esc(link) + '" />' +
        '<button class="acct-btn acct-btn-small" type="button" data-tm="share" data-link="' + esc(link) + '" data-name="' + esc(m.team_name) + '">' + esc(T('tmShare')) + '</button></div></div>';
    }
    // payment
    if (m.is_captain && !m.paid_at && (m.status === 'forming' || m.status === 'submitted')) {
      if (m.payment_status === 'waiting') h += '<p class="acct-msg acct-msg-info">' + esc(T('tmPayWaiting')) + '</p>';
      else {
        h += '<div class="tm-pay"><h3 class="tm-sub">' + esc(T('tmPayTitle', { amount: money(m.price) })) + '</h3>' +
          (m.payment_status === 'rejected' ? '<p class="acct-msg acct-msg-error">' + esc(T('tmPayRejected')) + '</p>' : '') +
          (m.payment_number ? '<ol class="tm-steps"><li>' + esc(T('tmPay1', { amount: money(m.price), number: m.payment_number })) + copyBtn(m.payment_number, 'tmCopyNumber') + '</li><li>' + esc(T('tmPay2', { code: m.join_code || '' })) + copyBtn(m.join_code, 'tmCopyCode') + '</li><li>' + esc(T('tmPay3')) + '</li></ol><p class="acct-visually-hidden" role="status" data-copied></p>'
                            : '<p class="acct-muted">' + esc(T('tmPayNoNumber')) + '</p>') +
          (!m.payment_number ? '</div>' : '<form class="tm-payform" data-team="' + m.team_id + '" novalidate><div class="acct-row"><div class="acct-field"><label for="txid-' + m.team_id + '">' + esc(T('tmTxid')) + '</label><input class="acct-input" id="txid-' + m.team_id + '" name="txid" aria-describedby="payMsg-' + m.team_id + '" maxlength="14" autocomplete="off" autocapitalize="characters" /></div>' +
          '<div class="acct-field"><label for="last4-' + m.team_id + '">' + esc(T('tmLast4')) + '</label><input class="acct-input" id="last4-' + m.team_id + '" name="last4" aria-describedby="payMsg-' + m.team_id + '" maxlength="4" inputmode="numeric" /></div></div>' +
          '<div class="tm-msg" id="payMsg-' + m.team_id + '" role="alert"></div><button class="acct-btn acct-btn-small" type="submit">' + esc(T('tmPaySend')) + '</button></form></div>');
      }
    } else if (m.paid_at) h += '<p class="tm-paid">' + esc(T('tmPaid', { when: date(m.paid_at) })) + '</p>';
    if (!m.is_captain && m.status !== 'confirmed') h += '<button class="acct-link" type="button" data-tm="leave" data-team="' + m.team_id + '">' + esc(T('tmLeave')) + '</button>';
    if (m.is_captain && !m.paid_at && m.payment_status !== 'waiting' && m.terms) h += '<button class="acct-link tm-withdraw" type="button" data-tm="withdraw">' + esc(T('tmWithdraw')) + '</button>';
    h += '<div class="tm-msg tm-team-msg"></div></section>';
    return h;
  }

  async function act(fn, args, msgSel, okText, done) {
    if (busy) return; busy = true;
    var r = await db.rpc(fn, args); busy = false;
    if (r.error) {
      // the page was old (another tab, a lost answer, the place released): show how things stand now, with the message
      if (/payment_waiting|already_paid|no_request|team_not_payable|pay_time_over|team_locked|already_in_team|squad_full|not_in_team/.test(r.error.message || '')) await render();
      say($(msgSel, box) ? msgSel : '.tm-msg', errText(r.error)); return false;
    }
    if (done) done();
    await render();
    if (okText) { var first = $('.tm-team-msg', box) || $('#tmStartMsg', box); if (first) first.innerHTML = '<p class="acct-msg acct-msg-ok">' + esc(okText) + '</p>'; }
    return true;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var panel = document.getElementById('p-team');
    if (!panel || typeof ocClient !== 'function') return;
    db = ocClient(); if (!db) return;
    panel.innerHTML = '<h2 class="acctx-panel-title" data-t="secTeam"></h2><div id="teamApp"><p class="acct-muted">' + esc(T('loading')) + '</p></div>';
    if (typeof ocApplyText === 'function') ocApplyText(panel);
    box = document.getElementById('teamApp');
    // render once the player is logged in and the account page is showing
    var tries = 0, wait = setInterval(function () {
      tries++;
      var app = document.querySelector('[data-view="app"]');
      if (app && !app.hidden) {
        clearInterval(wait); render();
        if (ocHasTeamInvite() && !location.hash) location.hash = 'team';   // after signing up: straight to the invite
      }
      if (tries > 120) clearInterval(wait);
    }, 500);
    // a team link opens the Team tab
    if (joinFromAddress() && location.hash !== '#team') setTimeout(function () { location.hash = 'team'; }, 0);
    document.addEventListener('oc:language', render);
    box.addEventListener('click', async function (e) {
      var b = e.target.closest('[data-tm]'); if (!b) return;
      var team = b.closest('[data-team]'), id = team && team.dataset.team, k = b.dataset.tm;
      if (k === 'join') act('request_join', { p_join_code: b.dataset.code }, '#tmJoinMsg', T('tmJoined'), joinForget);
      if (k === 'join-cancel') { joinForget(); render(); }
      if (k === 'accept') act('captain_decide', { p_team: id, p_player: b.dataset.p, p_approve: true }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'decline') act('captain_decide', { p_team: id, p_player: b.dataset.p, p_approve: false }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'vice') act('captain_set_vice', { p_team: id, p_player: b.dataset.p || null }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'remove' && window.confirm(T('tmRemoveConfirm'))) act('captain_remove', { p_team: id, p_player: b.dataset.p }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'withdraw' && window.confirm(T('tmWithdrawConfirm'))) act('withdraw_team', { p_team: id }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'leave' && window.confirm(T('tmLeaveConfirm'))) act('leave_team', { p_team: b.dataset.team }, '[data-team="' + b.dataset.team + '"] .tm-team-msg');
      if (k === 'copy') copy(b);
      if (k === 'share') {
        var text = T('tmShareText', { team: b.dataset.name });
        if (navigator.share) navigator.share({ title: 'Obsidian Cup', text: text, url: b.dataset.link }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.link).then(function () { b.textContent = T('copied'); });
      }
    });
    box.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (e.target.id === 'tmStartForm') {
        var cat = $('#tmCat', box).value, name = $('#tmName', box).value.trim();
        if (!cat) { say('#tmStartMsg', T('tmErrCategory')); return; }
        if (name.length < 2) { say('#tmStartMsg', T('tmErrName')); return; }
        act('start_team', { p_category: cat, p_team_name: name }, '#tmStartMsg', T('tmStarted'));
      }
      if (e.target.classList.contains('tm-coach')) act('captain_set_coach', { p_team: e.target.dataset.team, p_name: e.target.coach.value }, '[data-team="' + e.target.dataset.team + '"] .tm-team-msg', T('tmCoachSaved'));
      if (e.target.classList.contains('tm-payform')) {
        var f = e.target, tx = f.txid.value.replace(/\s/g, '').toUpperCase(), l4 = f.last4.value.trim();
        var wrong = !/^[A-Z0-9]{8,12}$/.test(tx) ? 'txid' : l4 && !/^\d{4}$/.test(l4) ? 'last4' : '';
        f.txid.setAttribute('aria-invalid', String(wrong === 'txid')); f.last4.setAttribute('aria-invalid', String(wrong === 'last4'));
        if (wrong) { f.querySelector('.tm-msg').innerHTML = '<p class="acct-msg acct-msg-error">' + esc(T(wrong === 'txid' ? 'tmErrTxid' : 'tmErrLast4')) + '</p>'; f[wrong].focus(); return; }
        act('submit_payment', { p_team: f.dataset.team, p_txid: tx, p_from_last4: l4 || null }, '[data-team="' + f.dataset.team + '"] .tm-team-msg', T('tmPaySent'));
      }
    });
  });
})();
