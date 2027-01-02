// My account → Team (owner, 30 Nov 2026; database 026). Start a team, join with
// the team link, manage the squad, pay by bKash with the transaction ID. Every
// rule is checked by the database; this page only shows the result.
(function () {
  'use strict';
  function $(q, r) { return (r || document).querySelector(q); }
  function esc(s) { return typeof ocEscape === 'function' ? ocEscape(s == null ? '' : String(s)) : String(s == null ? '' : s); }
  function T(k, v) { return typeof t === 'function' ? t(k, v) : k; }
  var db, box, busy = false, myId = null, H = window.ocTeamHub;   // js/team-hub.js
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
                player_not_ready: 'tmErrNotReady', squad_at_minimum: 'tmErrMinimum', team_needs_you: 'tmErrNeedsYou', coach_name: 'tmErrCoach', no_request: 'tmErrNoRequest', payment_waiting: 'tmErrPayWaiting', squad_full: 'tmErrSquadFull',
                join_code_invalid: 'tmErrJoinCode', team_not_payable: 'tmErrNotPayable', category_full: 'tmErrFull', pay_too_few: 'tmErrTooFew', pay_not_ready: 'tmErrPayReady', last4_invalid: 'tmErrLast4', captain_cannot_leave: 'tmErrCaptainLeave' };
    for (var k in map) if (m.indexOf(k) >= 0) return T(map[k]);
    return typeof ocErrorMessage === 'function' ? ocErrorMessage(e) : T('genericError');
  }
  function say(where, text, kind) {
    var el = $(where, box); if (el) el.innerHTML = text ? '<p class="acct-msg acct-msg-' + (kind || 'error') + '">' + esc(text) + '</p>' : '';
    if (el && text) el.scrollIntoView({ block: 'nearest' });   // the button may be far below the message
  }
  function date(d, withTime) {
    if (!d) return '';
    var o = withTime ? { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true } : { day: 'numeric', month: 'long', year: 'numeric' };
    if (withTime && typeof ocLang === 'function' && ocLang() === 'bn') {   // "২ জানু, সকাল ৯:২৬", the same parts of the day as the emails
      var x = new Date(Date.parse(d) + 6 * 36e5), h = x.getUTCHours();   // always the time in Dhaka, also on a phone abroad
      return x.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', timeZone: 'UTC' }) + ', ' + (h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত') + ' ' +
        num(h % 12 || 12) + ':' + (num(100 + x.getUTCMinutes())).slice(1);
    }
    o.timeZone = 'Asia/Dhaka';
    return new Date(d.length === 10 ? d + 'T00:00:00+06:00' : d).toLocaleString(typeof ocLang === 'function' && ocLang() === 'bn' ? 'bn-BD' : 'en-GB', o);
  }
  function num(n) { return typeof ocLang === 'function' && ocLang() === 'bn' ? Number(n).toLocaleString('bn-BD') : String(n); }
  function money(n) { return n == null ? '—' : '৳' + Number(n).toLocaleString(typeof ocLang === 'function' && ocLang() === 'bn' ? 'bn-BD' : 'en-IN'); }

  // What a player agrees to when joining, and a captain when starting a team. Saved in consent_records with
  // the version; somebody who agreed to this version before is not asked again.
  var agreed = {}, PLAY = ['participation'], CAPTAIN = ['participation', 'captain_declaration', 'payment'];
  function missing(docs) { return docs.filter(function (k) { return agreed[k] !== OC_LEGAL[k]; }); }
  function docLink(k, word) { return '<a href="/pages/legal.html?doc=' + k + '" target="_blank" rel="noopener">' + esc(T(word)) + '</a>'; }
  function ticks(docs, id) {
    var need = missing(docs), box = function (n, html) { return '<label class="acct-check"><input type="checkbox" data-agree id="' + id + n + '" /><span>' + html + '</span></label>'; };
    if (!need.length) return '';
    return '<div class="tm-agree" data-docs="' + need.join(' ') + '">' +
      (need.indexOf('participation') >= 0 ? box(1, esc(T('agPlay')).replace('{doc}', docLink('participation', 'agPlayDoc')) + ' ' + esc(T('agUnder18'))) : '') +
      (need.indexOf('payment') >= 0 || need.indexOf('captain_declaration') >= 0 ? box(2, esc(T('agPay')).replace('{doc1}', docLink('captain_declaration', 'agCapDoc')).replace('{doc2}', docLink('payment', 'agPayDoc'))) : '') + '</div>';
  }
  // the must-read page (owner, 29 Dec 2026): once for each tournament, before a captain starts a team or a player joins one
  var readNow = {};
  function readKey(who, what) { return 'oc_read:' + who + ':' + myId + ':' + what; }
  function wasRead(key) { try { return !!readNow[key] || localStorage.getItem(key) === '1'; } catch (e) { return !!readNow[key]; } }
  function mustRead(who, key, more) {
    var li = ''; for (var i = 1; i <= 6; i++) li += '<li><b aria-hidden="true">' + num(i) + '</b><div><h3>' + esc(T(who + 'H' + i)) + '</h3><p>' + esc(T(who + 'P' + i)) + '</p></div></li>';
    return '<div class="mr"><p class="mr-for">' + esc(T(who + 'For')) + '</p><h2 tabindex="-1">' + esc(T(who + 'Title')) + '</h2>' + (more || '') + '<p class="mr-lead">' + esc(T(who + 'Lead')) + '</p><ol>' + li + '</ol>' +
      '<button class="acct-btn" type="button" data-tm="read" data-read="' + esc(key) + '" data-who="' + who + '">' + esc(T(who + 'Btn')) + '</button></div>';
  }
  async function agree(root, where) {   // true when everything needed is ticked and saved
    var a = $('.tm-agree', root); if (!a) return true;
    var open = $('[data-agree]:not(:checked)', a); if (open) { say(where, T('agNeed')); open.focus(); return false; }
    if (busy) return false; busy = true;
    var r = await db.from('consent_records').insert(a.dataset.docs.split(' ').map(function (k) { return { doc_key: k, doc_version: OC_LEGAL[k], doc_lang: 'en', choice: 'accepted', context: 'team', user_agent: navigator.userAgent.slice(0, 400) }; }));
    busy = false;
    if (r.error) { say(where, errText(r.error)); return false; }
    a.dataset.docs.split(' ').forEach(function (k) { agreed[k] = OC_LEGAL[k]; });
    return true;
  }

  // drawn once at a time: a slower, older answer never replaces a newer one, or what is being typed
  var turn = 0, drawnIn = null, me = null;
  // Captains and vice captains with a match: a way to the line-up page (046). Quiet while there is none.
  var hasMatch = null;
  async function matchLink(box) {
    if (hasMatch === null) { var r = await ocClient().rpc('score_list'); hasMatch = !!(r && r.data && (r.data.matches || []).some(function (m) { return /^cap/.test(m.lvl); })); }
    if (hasMatch && !$('.tm-score', box)) box.insertAdjacentHTML('afterbegin', '<p class="tm-score"><a class="acct-btn" href="score.html">' + esc(T('scCap')) + '</a><span class="acct-hint">' + esc(T('scCapNote')) + '</span></p>');
  }
  async function render() {
    if (!box || !db) return;
    var mineTurn = ++turn; drawnIn = typeof ocLang === 'function' ? ocLang() : 'en';
    if (!myId) { var ses = await db.auth.getSession(); myId = ses && ses.data && ses.data.session && ses.data.session.user ? ses.data.session.user.id : null; }
    var join = joinFromAddress() || joinRead();
    var res = await Promise.all([db.rpc('my_teams'), db.rpc('open_categories'), db.rpc('my_team_terms'), db.from('teams').select('id, coach_name, event_id, events(sport, starts_on, ends_on, venue, status), event_categories(gender, max_age, special_role, max_special)'),
      db.from('team_payments').select('id, team_id, txid, amount, submitted_at').eq('status', 'received'),
      db.from('profiles').select('avatar_version, photo_ok, verified_at').eq('id', myId).maybeSingle(), db.from('id_submissions').select('submitted_at').eq('player_id', myId).maybeSingle(), db.from('my_consents').select('*'), db.from('teams').select('id, category_id, place_held_until'),
      db.from('teams').select('id, release_why').not('release_why', 'is', null)]);
    if (mineTurn !== turn) return;
    if (res[0].error || res[1].error) { var bad = res[0].error || res[1].error, down = typeof ocIsDown === 'function' && ocIsDown(bad);
      box.innerHTML = '<p class="acct-msg acct-msg-' + (down ? 'error' : 'info') + '">' + esc(down ? ocErrorMessage(bad) : T('tmNotReady')) + '</p>'; return; }
    var mine = res[0].data || [], open = res[1].data || [];
    // vice captain and late charge (034); without them the rest still works
    (res[2].data || []).forEach(function (x) { mine.forEach(function (m) { if (m.team_id === x.team_id) m.terms = x; }); });
    (res[3].data || []).forEach(function (x) { mine.forEach(function (m) { if (m.team_id === x.id) { m.coach = x.coach_name || ''; m.info = x; } }); });   // 036
    (res[8].data || []).forEach(function (x) { mine.forEach(function (m) { if (m.team_id !== x.id) return;   // 042: a category with a limit
      m.held = x.place_held_until && new Date(x.place_held_until) > new Date() ? x.place_held_until : null;
      m.places = (res[1].data || []).filter(function (c) { return c.category_id === x.category_id && c.team_slots; })[0]; }); });
    (res[9].data || []).forEach(function (x) { mine.forEach(function (m) { if (m.team_id === x.id) m.gone = x.release_why; }); });   // 044
    (res[4].data || []).forEach(function (x) { mine.forEach(function (m) { if (m.team_id === x.team_id) m.invoice = x; }); });
    me = res[5].data && !Array.isArray(res[5].data) ? res[5].data : null;   // the player's own photo and ID, to say what is left to do
    (res[7].data || []).forEach(function (c) { if (c.choice === 'accepted') agreed[c.doc_key] = c.doc_version; });
    if (me) me.id_sent = !!(res[6].data && res[6].data.submitted_at);
    var html = '';
    if (join) {
      var info = await db.rpc('team_by_code', { p_join_code: join });
      var tm = info.data && info.data[0];
      // already in this team, or already asked: the team card below says so
      if (tm && mine.some(function (m) { return m.status !== 'withdrawn' && m.team_name === tm.team_name && m.event_name === tm.event_name && m.category === tm.category; })) { joinForget(); join = ''; }
    }
    if (join) {
      var key = tm && readKey('mrPly', tm.event_name);
      if (tm && !wasRead(key)) html += '<section class="acct-card tm-join">' + mustRead('mrPly', key, '<p class="tm-join-name"><strong>' + esc(tm.team_name) + '</strong> · ' + esc(tm.event_name) + ' · ' + esc(tm.category) + '</p>') +
        '<button class="acct-link mr-no" type="button" data-tm="join-cancel">' + esc(T('cancel')) + '</button></section>';
      else html += '<section class="acct-card tm-join"><h2>' + esc(T('tmJoinTitle')) + '</h2>' +
        (tm ? '<p class="tm-join-name"><strong>' + esc(tm.team_name) + '</strong> · ' + esc(tm.event_name) + ' · ' + esc(tm.category) + '</p><p class="acct-muted">' + esc(T('tmJoinHow')) + '</p>' + ticks(PLAY, 'agJoin') +
              '<div class="tm-actions"><button class="acct-btn" type="button" data-tm="join" data-code="' + esc(join) + '">' + esc(T('tmJoinBtn')) + '</button>' +
              '<button class="acct-btn acct-btn-ghost" type="button" data-tm="join-cancel">' + esc(T('cancel')) + '</button></div>'
            : '<p class="acct-muted">' + esc(T('tmErrJoinCode')) + '</p><button class="acct-btn acct-btn-ghost" type="button" data-tm="join-cancel">' + esc(T('adminClose')) + '</button>') +
        '<div class="tm-msg" id="tmJoinMsg"></div></section>';
    }
    for (var i = 0; i < mine.length; i++) html += await teamCard(mine[i]);
    // a category the player already has a team in is not offered again
    open = open.filter(function (c) { return !mine.some(function (m) { return m.status !== 'withdrawn' && m.event_name === c.event_name && m.category === c.category; }); });
    if (open.length) {
      // a player with an invite or a team does not need this form in front of them: one closed row
      var aside = !!join || mine.some(function (m) { return m.status !== 'withdrawn'; });
      var start = '<p class="acct-muted">' + esc(T('tmStartIntro')) + '</p><p class="tm-start-not">' + esc(T('tmStartNot')) + '</p>' +
        '<form id="tmStartForm" novalidate><div class="acct-field"><label for="tmCat">' + esc(T('tmCategory')) + '</label><select class="acct-select" id="tmCat">' +
        '<option value="">' + esc(T('choose')) + '</option>' + open.map(function (c) {
          return '<option value="' + c.category_id + '">' + esc(c.event_name + ' · ' + c.category + ' · ' + money(c.price) +
            (c.places_left === 0 ? ' · ' + T('tmWaitlistOnly') : c.places_left === 1 ? ' · ' + T('tmPlaceLeft') : c.places_left != null ? ' · ' + T('tmPlacesLeft', { n: num(c.places_left) }) : '')) + '</option>';
        }).join('') + '</select></div>' +
        '<div class="acct-field"><label for="tmName">' + esc(T('tmTeamName')) + '</label><input class="acct-input" id="tmName" maxlength="40" autocomplete="off" /></div>' + ticks(CAPTAIN, 'agStart') +
        '<div class="tm-msg" id="tmStartMsg"></div><button class="acct-btn" type="submit">' + esc(T('tmStartBtn')) + '</button></form>';
      var ck = readKey('mrCap', open.map(function (c) { return c.event_name; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort().join('|'));
      var unread = !wasRead(ck); if (unread) start = mustRead('mrCap', ck, '<p class="tm-start-not">' + esc(T('tmStartNot')) + '</p>');
      html += '<section class="acct-card tm-start">' + (aside ? H.fold('start', T(join ? 'thStartOwn' : 'thStartMore'), start) : (unread ? '' : '<h2>' + esc(T('tmStartTitle')) + '</h2>') + start) + '</section>';
    }
    if (!mine.length && !open.length) {
      html += '<section class="acct-card acctx-team"><span class="acctx-art acctx-art-set" aria-hidden="true"></span><p class="acctx-badge">' + esc(T('teamBadge')) +
        '</p><h2>' + esc(T('tmClosedTitle')) + '</h2><p class="acctx-lead">' + esc(T('tmClosedLead')) + '</p>' +
        '<ol class="acctx-steps"><li>' + esc(T('tmHow1')) + '</li><li>' + esc(T('tmHow2')) + '</li><li>' + esc(T('tmHow3')) + '</li></ol>' +
        '<a class="acct-btn acct-btn-small" href="/pages/register.html">' + esc(T('tmHowLink')) + '</a></section>';
    }
    if (mineTurn === turn) { box.innerHTML = html; matchLink(box); }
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
  function share(b, text, url) {   // the phone's own share sheet; on a laptop the text is copied
    if (navigator.share) navigator.share({ title: 'Obsidian Cup', text: text, url: url }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text + ' ' + url).then(function () { say('.tm-team-msg', T('thShareCopied'), 'ok'); }, function () { byHand(b); });
    else byHand(b);
  }
  function byHand(b) {   // no share sheet and no copying: show the link itself
    var i = $('.tm-link input', b.closest('[data-team]')); if (!i) return;
    var d = i.closest('details'); if (d) d.open = true;
    say('.tm-team-msg', T('thShareManual'), 'info'); i.focus(); i.select();
  }
  function payBy(m) {
    var x = m.terms || {}, v = { when: date(m.slot_held_until, true), last: date(x.pay_until, true), fee: money(x.late_fee_per_day), charge: money(x.late_charge) };
    if (x.late_charge) return T('tmLate', v);
    return T(x.late_fee_per_day && x.pay_until > m.slot_held_until ? 'tmPayByLate' : 'tmPayBy', v);
  }
  async function teamCard(m) {
    // the time to pay ran out: say so, instead of the team just disappearing (034)
    if (m.status === 'withdrawn') return '<section class="acct-card tm-team" data-team="' + m.team_id + '"><div class="tm-head"><div><p class="tm-kicker">' + esc(m.event_name + ' · ' + m.category) +
      '</p><h2>' + esc(m.team_name) + '</h2></div><span class="tm-st tm-st-withdrawn">' + esc(T(STATUS.withdrawn)) + '</span></div><p class="tm-need">' + esc(T(m.gone === 'ids' ? 'tmReleasedIds' : m.gone === 'full' ? 'tmReleasedFull' : 'tmReleased')) + '</p></section>';
    var roster = (await db.rpc('team_roster', { p_team: m.team_id })).data || [];
    // 044: the captain can pay only when enough players are in and every one of them is ready
    var ids = m.my_status === 'approved' && !m.paid_at ? await db.rpc('team_ids_missing', { p_team: m.team_id }) : null, noId = ids && !ids.error && Array.isArray(ids.data) ? ids.data.map(function (x) { return x.player_id; }) : null;
    var why = function (r) { return T(r.problem === 'id_not_checked' && noId && r.status === 'approved' ? (noId.indexOf(r.player_id) >= 0 ? 'tmWhyNoId' : 'tmWhyIdWait') : WHY[r.problem] || 'tmWhyProfile'); };
    var squadIn = roster.filter(function (r) { return r.status === 'approved'; }), waitFor = squadIn.filter(function (r) { return r.problem; }), few = m.min_players - squadIn.length;
    var notYet = m.is_captain && !m.paid_at && (m.status === 'forming' || m.status === 'waitlist') && m.payment_status !== 'rejected' && (waitFor.length > 0 || few > 0);
    var link = m.join_code ? location.origin + '/pages/account.html?join=' + m.join_code : '';
    var vice = m.terms && m.terms.vice_id, lead = m.is_captain || (!!vice && vice === myId), over = H.over(m), asking = m.my_status === 'requested';
    var st = '<span class="tm-st tm-st-' + m.status + '">' + esc(T(STATUS[m.status] || 'tmStForming')) + '</span>';
    // what is still missing
    var need = m.status === 'confirmed' ? T('tmAllSet') : m.status === 'waitlist' ? T('tmWaitlistNote') : T(READY[m.ready_problem] || (m.paid_at ? 'tmRdSoon' : 'tmRdNotPaid'), { min: num(m.min_players) });
    var unpaid = !m.paid_at && m.status !== 'confirmed' && m.status !== 'waitlist', sent = m.payment_status === 'waiting';
    if (unpaid) need = sent ? T('tmPayWaiting') : m.is_captain ? '' : T('tmRdCaptainPays');
    var x = m.terms || {}, by = m.slot_held_until && date(m.slot_held_until, true);
    var fee = sent ? T('tmPayWaiting') : !m.is_captain ? (by ? T('thS3cap', { when: by }) : T('tmRdCaptainPays')) : m.payment_status === 'rejected' ? T('tmPayRejected') : !by ? '' : x.late_charge ? payBy(m) : T('thS3by', { when: by });
    if (m.is_captain && !sent && !m.paid_at && m.price != null) fee = T('thS3one', { amount: money(m.price) }) + (fee ? ' ' + fee : '');
    if (notYet && !sent) fee = T('tmIdsFirst') + (m.status === 'forming' && by && !x.late_charge ? ' ' + T('thS3by', { when: by }) : '');
    if (m.status === 'waitlist') fee = '';
    var part = function (id, title, body, side) { return H.fold(id + ':' + m.team_id, title, body, side, id + '-' + m.team_id); };
    var card = function (title, body) { return '<section class="acct-card th-card"><h3 class="tm-sub">' + esc(title) + '</h3>' + body + '</section>'; };
    var top = '<div class="tm-team th" data-team="' + m.team_id + '"><section class="acct-card th-hero">' +
      '<div class="tm-head"><div><p class="tm-kicker">' + esc(m.event_name + ' · ' + m.category) + '</p><h2>' + esc(m.team_name) + '</h2></div>' + (m.status === 'waitlist' ? st : '') + '</div>' + H.count(m) + '<div class="tm-msg tm-team-msg" role="status"></div>' +
      H.steps(m, roster, myId, { me: me, why: WHY, need: need, link: link, fee: fee, notYet: notYet }) + '</section>';
    var asks = H.requests(m, roster, WHY);   // somebody is waiting for an answer: that comes first
    if (asks) top = top.replace('<section class="acct-card th-hero">', asks + '<section class="acct-card th-hero">');
    var facts = part('cup', T('thCup'), H.facts(m), m.info && m.info.events && m.info.events.venue) + H.lists(m), rules = card(T('thRules'), H.rules(m)), h = '';
    if (asking) return top + card(T('thMore'), facts) + rules + '<p class="th-end"><button class="acct-link" type="button" data-tm="leave" data-team="' + m.team_id + '">' + esc(T('tmLeave')) + '</button></p></div>';
    // squad: a confirmed team can still change players until the lists lock, 5 days before (035)
    var open = !over && (!(m.paid_at || m.status === 'confirmed' || m.status === 'submitted') || !m.starts_on || H.today() < H.shift(m.starts_on, -5));
    h = '<ul class="tm-roster">' + roster.filter(function (r) { return !m.is_captain || r.status !== 'requested'; }).map(function (r) {
      var prob = r.problem ? '<span class="tm-prob">' + esc(why(r)) + '</span>' : (r.status === 'approved' && (m.is_captain || r.player_id === myId) ? '<span class="tm-ok">' + esc(T('tmPlayerOk')) + '</span>' : '');
      var btns = '';
      if (m.is_captain && r.status === 'approved' && r.player_id !== myId && open) btns = '<button class="acct-link" type="button" data-tm="remove" data-p="' + r.player_id + '">' + esc(T('tmRemove')) + '</button>';
      if (m.is_captain && !over && m.terms && r.status === 'approved' && r.player_id !== myId) btns = '<button class="acct-link" type="button" data-tm="vice" data-p="' + (r.player_id === vice ? '' : r.player_id) + '">' + esc(T(r.player_id === vice ? 'tmUnVice' : 'tmMakeVice')) + '</button>' + btns;
      // the buttons for one player stay closed, so that the list is only names and how they stand
      if (btns && r.status === 'approved') btns = '<details class="th-edit"><summary aria-label="' + esc(T('thChange') + ': ' + r.name) + '">' + esc(T('thChange')) + '</summary><div>' + (r.player_code ? '<span class="tm-code">' + esc(r.player_code) + '</span>' : '') + btns + '</div></details>';
      return '<li><div><strong>' + esc(r.name) + '</strong>' + (r.status === 'requested' ? ' <span class="tm-st tm-st-forming">' + esc(T('tmRequested')) + '</span>' : '') + (r.player_id === vice ? ' <span class="tm-st">' + esc(T('tmVice')) + '</span>' : '') + (m.is_captain && r.player_id === myId ? ' <span class="tm-st">' + esc(T('thCaptain')) + '</span>' : '') + (prob ? '<br>' + prob : '') + '</div><div class="tm-btns">' + btns + '</div></li>';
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
    var squad = part('squad', T('thSquad'), h, T('thOf', { n: num(m.players), max: num(m.max_players) })); h = '';
    // payment
    if (over && !m.paid_at) h += '';
    else if (m.is_captain && !m.paid_at && (m.status === 'forming' || m.status === 'submitted')) {
      var when = (m.held ? '<p class="tm-deadline">' + esc(T('tmPlaceHeld', { when: date(m.held, true) })) + '</p>' : (m.slot_held_until ? '<p class="tm-deadline">' + esc(payBy(m)) + '</p>' : '') +
            (m.places ? '<p class="tm-deadline">' + esc(T('tmPlacesPay', { n: num(m.places.places_left), all: num(m.places.team_slots) })) + '</p>' : ''));
      if (m.payment_status === 'waiting') h += '<p class="acct-msg acct-msg-info">' + esc(T('tmPayWaiting')) + '</p>';
      else if (notYet) {
        h += '<div class="tm-pay"><h4 class="tm-sub">' + esc(T('tmPayTitle', { amount: money(m.price) })) + '</h4>' + when + '<p>' + esc(T('tmIdsFirst')) + '</p><ul class="tm-wait">' +
          (few > 0 ? '<li>' + esc(T(few === 1 ? 'tmFewOne' : 'tmFewMore', { n: num(few), min: num(m.min_players) })) + '</li>' : '') +
          waitFor.map(function (r) { return '<li><strong>' + esc(r.name) + '</strong>: ' + esc(why(r)) + '</li>'; }).join('') + '</ul><p class="acct-muted">' + esc(T('tmIdsHow')) + '</p></div>';
      }
      else {
        h += '<div class="tm-pay"><h4 class="tm-sub">' + esc(T('tmPayTitle', { amount: money(m.price) })) + '</h4>' + when +
          (m.payment_status === 'rejected' ? '<p class="acct-msg acct-msg-error">' + esc(T('tmPayRejected')) + '</p>' : '') +
          (m.payment_number ? '<p class="acct-muted th-payhow">' + esc(T('thPayHow')) + ' <a href="/pages/legal.html?doc=payment" target="_blank" rel="noopener">' + esc(T('thPayRules')) + '</a></p>' + ocBkash.guide(m, copyBtn) : '<p class="acct-muted">' + esc(T('tmPayNoNumber')) + '</p>') +
          (!m.payment_number ? '</div>' : '<form class="tm-payform" data-team="' + m.team_id + '" novalidate><div class="acct-field"><label for="txid-' + m.team_id + '">' + esc(T('tmTxid')) + '</label><input class="acct-input" id="txid-' + m.team_id + '" name="txid" aria-describedby="payHint-' + m.team_id + ' payMsg-' + m.team_id + '" autocomplete="off" autocapitalize="characters" spellcheck="false" /><p class="acct-hint" id="payHint-' + m.team_id + '">' + esc(T('bkIdHint')) + '</p></div>' +
          '<div class="acct-field"><label for="last4-' + m.team_id + '">' + esc(T('tmLast4')) + '</label><input class="acct-input" id="last4-' + m.team_id + '" name="last4" aria-describedby="payMsg-' + m.team_id + '" maxlength="4" inputmode="numeric" /></div>' +
          '<div class="tm-msg" id="payMsg-' + m.team_id + '" role="alert"></div><button class="acct-btn acct-btn-small" type="submit">' + esc(T('tmPaySend')) + '</button></form></div>');
      }
    } else if (m.paid_at) h += '<p class="tm-paid">' + esc(T('tmPaid', { when: date(m.paid_at) })) + '</p>' + (lead && m.invoice ? invoice(m) : '');
    else if (lead) h += '<p class="acct-muted">' + esc(m.status === 'waitlist' ? T('tmWaitlistNote') : sent ? T('tmPayWaiting') : T('tmRdCaptainPays')) + '</p>';
    var pay = lead && h ? part('pay', T('thPayment'), h, T(m.paid_at ? 'thPaid' : sent ? 'thFeeWait' : 'thNotPaid')) : ''; h = '';
    if (!m.is_captain && m.status !== 'confirmed' && open) h += '<button class="acct-link" type="button" data-tm="leave" data-team="' + m.team_id + '">' + esc(T('tmLeave')) + '</button>';
    if (m.is_captain && !m.paid_at && m.payment_status !== 'waiting' && m.terms && !over) h += '<button class="acct-link tm-withdraw" type="button" data-tm="withdraw">' + esc(T('tmWithdraw')) + '</button>';
    // the fee comes first until it is paid
    return top + card(T('thMore'), (m.paid_at ? squad + pay : pay + squad) + facts) + rules + (h ? '<p class="th-end">' + h + '</p>' : '') + '</div>';
  }
  // the same invoice as in the email (035), to print or save
  function invoice(m) {
    var y = m.invoice, row = function (k, v) { return '<div><dt>' + esc(T(k)) + '</dt><dd>' + esc(v) + '</dd></div>'; };
    return '<div class="th-invoice" id="inv-' + m.team_id + '"><p class="th-invoice-brand">Obsidian Cup</p><h4>' + esc(T('thInvoice')) + '</h4><dl class="th-facts">' + row('thInvNo', 'OC-' + String(y.id).slice(0, 8).toUpperCase()) +
      row('evTeam', m.team_name + ' · ' + m.category) + row('thCup', m.event_name) + row('thInvAmount', money(y.amount)) + row('tmTxid', y.txid) + row('thInvSent', date(y.submitted_at, true)) + '</dl></div>' +
      (typeof ocInApp === 'function' && ocInApp() ? '' : '<button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-tm="print">' + esc(T('thInvPrint')) + '</button>') + '<p class="acct-hint">' + esc(T('thInvMail')) + '</p>';
  }

  async function act(fn, args, msgSel, okText, done) {
    if (busy) return; busy = true;
    var r = await db.rpc(fn, args); busy = false;
    if (r.error) {
      // the page was old (another tab, a lost answer, the place released): show how things stand now, with the message
      if (/payment_waiting|category_full|already_paid|no_request|team_not_payable|pay_time_over|team_locked|already_in_team|squad_full|not_in_team/.test(r.error.message || '')) await render();
      say($(msgSel, box) ? msgSel : '.tm-msg', errText(r.error)); return false;
    }
    if (done) done();
    await render();
    if (okText) { var first = $('[data-team="' + (args.p_team || '') + '"] .tm-team-msg', box) || $('.tm-team-msg', box) || $('#tmStartMsg', box); if (first) { first.innerHTML = '<p class="acct-msg acct-msg-ok">' + esc(okText) + '</p>'; first.scrollIntoView({ block: 'nearest' }); } }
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
    document.addEventListener('oc:language', function () { if (drawnIn && drawnIn !== ocLang()) render(); });
    H.watch(box, db);
    box.addEventListener('click', async function (e) {
      var b = e.target.closest('[data-tm]'); if (!b) return;
      var team = b.closest('[data-team]'), id = team && team.dataset.team, k = b.dataset.tm;
      if (k === 'join' && await agree(b.closest('.tm-join'), '#tmJoinMsg')) act('request_join', { p_join_code: b.dataset.code }, '#tmJoinMsg', T('tmJoined'), joinForget);
      if (k === 'read') {
        readNow[b.dataset.read] = true; try { localStorage.setItem(b.dataset.read, '1'); } catch (x) { /* private window: remembered until the page closes */ }
        var ply = b.dataset.who === 'mrPly'; await render();
        var next = $(ply ? '.tm-join' : '.tm-start', box); if (!next) return;
        if (ply && !$('.tm-agree', next)) { var j = $('[data-tm=join]', next); if (j) { j.click(); return; } }   // nothing left to tick: ask to join right away
        var f = $(ply ? '[data-agree], [data-tm=join]' : '#tmCat', next); if (f) f.focus({ preventScroll: true });
        next.scrollIntoView({ block: 'start' });
      }
      if (k === 'join-cancel') { joinForget(); render(); }
      if (k === 'accept') act('captain_decide', { p_team: id, p_player: b.dataset.p, p_approve: true }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'decline') act('captain_decide', { p_team: id, p_player: b.dataset.p, p_approve: false }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'vice') act('captain_set_vice', { p_team: id, p_player: b.dataset.p || null }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'remove' && window.confirm(T('tmRemoveConfirm'))) act('captain_remove', { p_team: id, p_player: b.dataset.p }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'withdraw' && window.confirm(T('tmWithdrawConfirm'))) act('withdraw_team', { p_team: id }, '[data-team="' + id + '"] .tm-team-msg');
      if (k === 'leave' && window.confirm(T('tmLeaveConfirm'))) act('leave_team', { p_team: b.dataset.team }, '[data-team="' + b.dataset.team + '"] .tm-team-msg');
      if (k === 'copy') copy(b);
      if (k === 'go') { var to = document.getElementById(b.dataset.to); if (to) { to.open = true; to.scrollIntoView({ block: 'start' }); to.querySelector('summary').focus({ preventScroll: true }); } }
      if (k === 'print') { document.querySelectorAll('.th-invoice').forEach(function (x) { x.classList.toggle('is-printing', x.id === 'inv-' + id); }); window.print(); }
      if (k === 'remind') share(b, T('thRemindText', { team: b.dataset.name }), location.origin + '/pages/account.html');
      if (k === 'share') {
        share(b, T('tmShareText', { team: b.dataset.name }), b.dataset.link);
      }
    });
    // only the transaction ID stays in the box, also when a whole message is pasted
    box.addEventListener('input', function (e) {
      if (e.target.name !== 'txid') return;
      var id = ocBkash.read(e.target.value); if (id) e.target.value = id;
    });
    box.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (e.target.id === 'tmStartForm') {
        var cat = $('#tmCat', box).value, name = $('#tmName', box).value.trim();
        if (!cat) { say('#tmStartMsg', T('tmErrCategory')); return; }
        if (name.length < 2) { say('#tmStartMsg', T('tmErrName')); return; }
        if (!(await agree(e.target, '#tmStartMsg'))) return;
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
