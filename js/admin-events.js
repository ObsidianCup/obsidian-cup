// Organiser page: tournaments, categories, teams and payments (database 026).
// Runs after js/admin.js has confirmed the two-step login. Everything is checked
// again by the database (only organisers may write events and categories).
(function () {
  'use strict';
  function $(q, r) { return (r || document).querySelector(q); }
  function esc(s) { return typeof ocEscape === 'function' ? ocEscape(s == null ? '' : String(s)) : String(s == null ? '' : s); }
  function T(k, v) { return typeof t === 'function' ? t(k, v) : k; }
  var db, events = [], openEv = null, lost = {};
  var STATUS = ['draft', 'open', 'closed', 'done'];
  var TEAMST = { forming: 'tmStForming', submitted: 'tmStSubmitted', confirmed: 'tmStConfirmed', waitlist: 'tmStWaitlist', withdrawn: 'tmStWithdrawn' };
  var READY = { not_paid: 'tmRdNotPaid', too_few_players: 'evRdTooFew', players_not_ready: 'evRdPlayers' };
  var money = function (n) { return n == null ? '—' : '৳' + Number(n).toLocaleString('en-IN'); };
  var dt = function (d) { return d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' }) : '—'; };   // every time on this page is Dhaka time
  var local = function (d) { return d ? new Date(Date.parse(d) + 6 * 36e5).toISOString().slice(0, 16) : ''; };
  var iso = function (v) { return v ? new Date(v.slice(0, 16) + ':00+06:00').toISOString() : null; };
  // payment deadlines are whole days in Dhaka, until 23:59:59; the last day to pay is 5 days before the first day (043)
  var day = function (d) { return d ? new Date(new Date(d).getTime() + 6 * 36e5).toISOString().slice(0, 10) : ''; };
  var endOf = function (v) { return v ? new Date(v + 'T23:59:59+06:00').toISOString() : null; };
  var lastPayDay = function (starts) { return new Date(new Date(starts + 'T00:00:00Z').getTime() - 5 * 864e5).toISOString().slice(0, 10); };
  var showDay = function (v) { return new Date(v + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); };
  var num = function (v) { return v === '' || v == null ? null : Number(v); };
  function msg(text, kind) { $('#evMsg').innerHTML = text ? '<p class="acct-msg acct-msg-' + (kind || 'error') + '">' + esc(text) + '</p>' : ''; if (text) $('#evMsg').scrollIntoView({ block: 'nearest' }); }   // the form is long: bring the answer on screen
  function err(e) {
    var m = String(e && e.message), own = { deadline_past: 'evErrPast', category_has_teams: 'evCatHasTeams', payment_waiting: 'evErrWaiting', not_released: 'evErrNotReleased', team_name_taken: 'evErrName', captain_in_other_team: 'evErrCaptain', pay_by: 'evNotReady', fee_bdt: 'evNotReady' };
    var ev = events.find(function (x) { return x.id === openEv; });
    if (m.indexOf('deadline_after_last_day') >= 0 && ev && ev.starts_on) return T('evErrLastDay', { last: showDay(lastPayDay(ev.starts_on)) });
    for (var k in own) if (m.indexOf(k) >= 0) return T(own[k]);
    return typeof ocErrorMessage === 'function' ? ocErrorMessage(e) : m;
  }

  async function load(done) {
    var r = await db.from('events').select('*, event_categories(*)').order('starts_on', { ascending: false, nullsFirst: true });
    if (r.error) { msg(T('evNotReady'), 'info'); return; }
    events = r.data || [];
    render(done);
  }
  // A list that arrives late is drawn again around what is being typed, never over it. `done` is the form that was just saved.
  function typed(done) {
    return [].filter.call(document.querySelectorAll('#evList .ev-form, #evList .cat-form'), function (f) {
      return f !== done && [].some.call(f.elements, function (x) { return x.name && (x.options ? [].some.call(x.options, function (o, i) { return o.selected !== (o.defaultSelected || (!x.querySelector('[selected]') && !i)); }) : x.value !== x.defaultValue); });
    }).map(function (f) {
      var a = document.activeElement, item = f.closest('.ev-item'), box = f.closest('details');
      return { item: item.id ? '' : item.dataset.id, cat: f.dataset.cat || '', kind: f.classList.contains('cat-form') ? '.cat-form' : '.ev-form', open: !!(box && box.open), node: item.id ? item : null,
        vals: [].filter.call(f.elements, function (x) { return x.name; }).map(function (x) { return [x.name, x.value]; }), at: f.contains(a) ? a.name : '' };
    });
  }
  function putBack(list) {
    list.forEach(function (t) {
      if (t.node) { $('#evList').prepend(t.node); if (t.at) $('[name=' + t.at + ']', t.node).focus({ preventScroll: true }); return; }
      var item = $('.ev-item[data-id="' + t.item + '"]'), f = item && $(t.kind, item); if (!f) return;
      if (t.cat) { var e = events.find(function (x) { return x.id === t.item; }), c = e && e.event_categories.find(function (x) { return x.id === t.cat; }); if (!c) return; f.outerHTML = catForm(t.item, c); f = $(t.kind, item); }
      t.vals.forEach(function (v) { if (f.elements[v[0]]) f.elements[v[0]].value = v[1]; });
      if (t.open && f.closest('details')) f.closest('details').open = true;
      if (t.at && f.elements[t.at]) f.elements[t.at].focus({ preventScroll: true });
    });
  }
  // one press, one save: a slow answer is no reason for a second tournament with the same name
  async function once(f, job) {
    if (f.dataset.busy) return; f.dataset.busy = '1';
    var b = $('[type=submit]', f); if (b) b.setAttribute('aria-disabled', 'true');
    try { await job(); } finally { delete f.dataset.busy; if (b) b.removeAttribute('aria-disabled'); }
  }
  var fid = 0;   // every box gets its own id, so its label belongs to it
  function eventForm(e) {
    e = e || {};
    var f = function (name, label, type, val, extra) { fid += 1; return '<div class="acct-field"><label for="evf' + fid + '">' + esc(T(label)) + '</label><input class="acct-input" id="evf' + fid + '" name="' + name + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '"' + (extra || '') + ' /></div>'; };
    return '<form class="ev-form" data-ev="' + (e.id || '') + '" novalidate>' +
      '<div class="acct-row">' + f('name', 'evName', 'text', e.name, ' maxlength="120"') +
      '<div class="acct-field"><label for="evfSport">' + esc(T('evSport')) + '</label><select id="evfSport" class="acct-select" name="sport"><option value="volleyball"' + (e.sport === 'football' ? '' : ' selected') + '>Volleyball</option><option value="football"' + (e.sport === 'football' ? ' selected' : '') + '>Futsal</option></select></div></div>' +
      '<div class="acct-row">' + f('starts_on', 'evStarts', 'date', e.starts_on) + f('ends_on', 'evEnds', 'date', e.ends_on) + '</div>' +
      f('venue', 'evVenue', 'text', e.venue, ' maxlength="160"') +
      '<div class="acct-row">' + f('registration_opens_at', 'evRegOpens', 'datetime-local', local(e.registration_opens_at)) + f('registration_closes_at', 'evRegCloses', 'datetime-local', local(e.registration_closes_at)) + '</div>' +
      '<div class="acct-row">' + f('price_early', 'evPriceEarly', 'number', e.price_early, ' min="0"') + f('early_until', 'evEarlyUntil', 'datetime-local', local(e.early_until)) + '</div>' +
      '<div class="acct-row">' + f('fee_bdt', 'evPriceRegular', 'number', e.fee_bdt, ' min="0"') + f('pay_by', 'evPayBy', 'date', day(e.pay_by)) + '</div>' +
      '<div class="acct-row">' + f('late_fee_per_day', 'evLateFee', 'number', e.id && e.late_fee_per_day != null && e.pay_by ? e.late_fee_per_day : 100, ' min="0"') + '</div>' +
      '<p class="acct-hint">' + esc(T('evPayByHint')) + '</p>' +
      f('payment_number', 'evPayNumber', 'tel', e.payment_number, ' inputmode="numeric" maxlength="11" placeholder="01XXXXXXXXX"') +
      '<p class="acct-hint">' + esc(T('evPayNumberHint')) + '</p>' +
      '<div class="adm-qbtns"><button class="acct-btn acct-btn-small" type="submit">' + esc(T('evSave')) + '</button><button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-ev-cancel>' + esc(T('cancel')) + '</button></div></form>';
  }
  function catForm(evId, c) {
    var edit = !!c; c = c || { gender: 'male', min_players: 6, max_players: 12, special_role: 'libero', max_special: 2, team_slots: 6 };
    var f = function (name, label, type, extra) { fid += 1; return '<div class="acct-field"><label for="evf' + fid + '">' + esc(T(label)) + '</label><input class="acct-input" id="evf' + fid + '" name="' + name + '" type="' + type + '" value="' + esc(c[name] == null ? '' : c[name]) + '"' + extra + ' /></div>'; };
    var sel = function (name, label, val, opts) { fid += 1; return '<div class="acct-field"><label for="evf' + fid + '">' + esc(T(label)) + '</label><select class="acct-select" id="evf' + fid + '" name="' + name + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>'; };
    var lv = (c.allowed_levels || []).join(','), levels = [['', T('evLevelsDefault')], ['amateur', T('evLevelsAmateur')], ['amateur,district', T('evLevelsBoth')]];
    if (!levels.some(function (o) { return o[0] === lv; })) levels.push([lv, lv]);
    return '<form class="cat-form" data-ev="' + evId + '" data-cat="' + (edit ? c.id : '') + '" novalidate><h4>' + esc(T(edit ? 'evEditCatTitle' : 'evAddCat')) + '</h4>' +
      '<div class="acct-row">' + f('name', 'evCatName', 'text', ' maxlength="60" placeholder="U19 boys"') +
      sel('gender', 'evCatWho', c.gender, [['male', T('evGBoys')], ['female', T('evGGirls')], ['any', T('evGAny')]]) + '</div>' +
      '<div class="acct-row">' + f('max_age', 'evMaxAge', 'number', ' min="5" max="99"') + f('team_slots', 'evSlots', 'number', ' min="1" max="200"') + '</div>' +
      '<div class="acct-row">' + f('min_players', 'evMinPlayers', 'number', ' min="1" max="40"') + f('max_players', 'evMaxPlayers', 'number', ' min="1" max="40"') + '</div>' +
      '<div class="acct-row">' + sel('special_role', 'evSpecial', c.special_role || '', [['libero', 'Libero'], ['goalkeeper', 'Goalkeeper'], ['', T('evNone')]]) + f('max_special', 'evMaxSpecial', 'number', ' min="0" max="5"') + '</div>' +
      '<div class="acct-row">' + f('fee_bdt', 'evCatFee', 'number', ' min="1"') + sel('levels', 'evLevels', lv, levels) + '</div>' +
      '<div class="adm-qbtns"><button class="acct-btn acct-btn-small" type="submit">' + esc(T(edit ? 'evSave' : 'evAddCatBtn')) + '</button>' +
      (edit ? '<button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-ev-cancel>' + esc(T('cancel')) + '</button>' : '') + '</div></form>';
  }
  function render(done) {
    var list = $('#evList'), keep = typed(done);
    if (!events.length) { list.innerHTML = '<p class="acct-muted">' + esc(T('evNone2')) + '</p>'; putBack(keep); return; }
    list.innerHTML = events.map(function (e) {
      var cats = (e.event_categories || []).slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
      var open = openEv === e.id;
      return '<article class="ev-item" data-id="' + e.id + '"><div class="ev-head"><div><strong>' + esc(e.name) + '</strong><br><span class="acct-hint">' +
        esc((e.starts_on ? showDay(e.starts_on) : '—') + ' · ' + (e.venue || '') + (e.fee_bdt == null ? '' : ' · ' + T('evPriceNow') + ' ' + money(e.fee_bdt))) + '</span></div>' +
        '<div class="adm-qbtns"><select class="acct-select ev-status" aria-label="' + esc(T('evStatus')) + '">' + STATUS.map(function (s) { return '<option value="' + s + '"' + (e.status === s ? ' selected' : '') + '>' + esc(T('evSt_' + s)) + '</option>'; }).join('') + '</select>' +
        '<button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-ev-open>' + esc(T(open ? 'adminClose' : 'evManage')) + '</button></div></div>' +
        (open ? '<div class="ev-body"><details><summary>' + esc(T('evEdit')) + '</summary>' + eventForm(e) + '</details>' +
          '<h4>' + esc(T('evCats')) + '</h4><ul class="ev-cats">' + (cats.map(function (c) {
            return '<li><strong>' + esc(c.name) + '</strong> <span class="acct-hint">' + esc([c.gender === 'female' ? T('evGGirls') : c.gender === 'male' ? T('evGBoys') : T('evGAny'),
              c.max_age ? T('evUpTo', { n: c.max_age }) : '', (c.min_players || 6) + '–' + (c.max_players || 12) + ' ' + T('evPlayers'), c.team_slots ? T('evSlotsN', { n: c.team_slots }) : '', c.fee_bdt ? money(c.fee_bdt) : ''].filter(Boolean).join(' · ')) +
              '</span> <button class="acct-link" type="button" data-cat-edit="' + c.id + '">' + esc(T('evEditCat')) + '</button> <button class="acct-link" type="button" data-cat-del="' + c.id + '">' + esc(T('evRemove')) + '</button></li>';
          }).join('') || '<li class="acct-muted">' + esc(T('evNoCats')) + '</li>') + '</ul>' + catForm(e.id) +
          '<h4>' + esc(T('evTeams')) + '</h4><div class="adm-qbtns"><button class="acct-btn acct-btn-small" type="button" data-ev-confirm>' + esc(T('evConfirmReady')) + '</button>' +
          '<button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-ev-release>' + esc(T('evRelease')) + '</button><button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-ev-sheet>' + esc(T('evSheet')) + '</button></div><p class="acct-hint">' + esc(T('evSheetHint')) + '</p><div class="ev-teams" data-ev-teams="' + e.id + '"><p class="acct-muted">' + esc(T('loading')) + '</p></div></div>' : '') +
        '</article>';
    }).join('');
    putBack(keep);
    if (openEv) loadTeams(openEv);
  }
  // the deadline of one team; organisers can change it, also after the place was released (034)
  function deadlineCell(x, t) {
    // lost over missing IDs, but it was a mistake: the place back, with everybody who was in it (045)
    if (x.status === 'withdrawn' && x.paid_at && lost[x.team_id] === 'ids') return '<button class="acct-link" type="button" data-back="' + x.team_id + '" data-name="' + esc(x.team_name) + '">' + esc(T('evGiveBack')) + '</button>';
    if (x.paid_at || !t || !/^(forming|submitted|withdrawn)$/.test(x.status)) return x.paid_at || !x.slot_held_until ? '—' : esc(dt(x.slot_held_until));
    var gone = x.status === 'withdrawn';
    if (gone && !t.pay_until) return '—';   // withdrawn, not released: nothing to give more time for
    return (gone ? '' : esc(dt(x.slot_held_until)) + (t.own_deadline ? ' <span class="acct-hint">' + esc(T('evOwnDeadline')) + '</span>' : '') +
      (t.late_charge ? '<br><span class="acct-hint">' + esc(T('evLateNow', { amount: money(t.late_charge) })) + '</span>' : '') + '<br>') +
      '<button class="acct-link" type="button" data-due="' + x.team_id + '" data-name="' + esc(x.team_name) + '" data-own="' + (t.own_deadline && !gone ? 1 : '') + '" data-at="' + esc(gone ? '' : x.slot_held_until || '') + '">' + esc(T(gone ? 'evMoreTime' : 'evChangeDeadline')) + '</button>';
  }
  function deadlineForm(b) {
    var old = $('.ev-dueform'); if (old) old.remove();
    var box = b.closest('.ev-teams'), at = b.dataset.at && new Date(b.dataset.at) > new Date() ? b.dataset.at : '';
    box.insertAdjacentHTML('beforeend', '<form class="ev-dueform" data-team="' + b.dataset.due + '" data-name="' + esc(b.dataset.name) + '" novalidate><div class="acct-field"><label for="evDueAt">' + esc(T('evNewDeadline', { team: b.dataset.name })) +
      '</label><input class="acct-input" id="evDueAt" name="at" type="date" value="' + day(at) + '" /></div><div class="adm-qbtns"><button class="acct-btn acct-btn-small" type="submit">' + esc(T('evSave')) + '</button>' +
      (b.dataset.own ? '<button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-due-general>' + esc(T('evGeneral')) + '</button>' : '') +
      '<button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-due-cancel>' + esc(T('cancel')) + '</button></div><div class="tm-msg"></div></form>');
    $('#evDueAt').focus();
  }
  async function saveDeadline(f, at) {
    var r = await db.rpc('admin_set_team_deadline', { p_team: f.dataset.team, p_at: at });
    if (r.error) { f.querySelector('.tm-msg').innerHTML = '<p class="acct-msg acct-msg-error">' + esc(err(r.error)) + '</p>'; return; }
    msg(T('evDeadlineSaved', { team: f.dataset.name }), 'ok'); loadTeams(openEv);
  }
  async function loadTeams(id) {
    var box = document.querySelector('[data-ev-teams="' + id + '"]'); if (!box) return;
    var both = await Promise.all([db.rpc('admin_event_teams', { p_event: id }), db.rpc('admin_team_terms', { p_event: id }), db.from('teams').select('id, coach_name, release_why').eq('event_id', id)]), r = both[0];
    if (r.error) { box.innerHTML = '<p class="acct-msg acct-msg-error">' + esc(err(r.error)) + '</p>'; return; }
    var rows = r.data || [], terms = {};
    (both[1].data || []).forEach(function (x) { terms[x.team_id] = x; });
    var coach = {}; (both[2].data || []).forEach(function (x) { coach[x.id] = x.coach_name; lost[x.id] = x.release_why; });
    box.innerHTML = rows.length ? '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>' + esc(T('evTeam')) + '</th><th>' + esc(T('evCat')) + '</th><th>' + esc(T('evStatus')) +
      '</th><th>' + esc(T('evDeadline')) + '</th><th>' + esc(T('evPlayers')) + '</th><th>' + esc(T('evPaid')) + '</th><th>' + esc(T('evMissing')) + '</th></tr></thead><tbody>' + rows.map(function (x) {
        return '<tr><td>' + esc(x.team_name) + '<br><span class="acct-hint">' + esc(x.captain_code || '') + (coach[x.team_id] ? '<br>' + esc(T('tmCoach') + ': ' + coach[x.team_id]) : '') + '</span></td><td>' + esc(x.category) + '</td><td>' + esc(T(x.status === 'withdrawn' && terms[x.team_id] && !terms[x.team_id].pay_until ? 'evWithdrawn' : TEAMST[x.status] || x.status)) +
          '</td><td>' + deadlineCell(x, terms[x.team_id]) + '</td><td>' + x.players + (x.players && x.status !== 'withdrawn' ? '<br><button class="acct-link" type="button" data-squad="' + x.team_id + '" aria-expanded="false">' + esc(T('evShowSquad')) + '</button>' : '') + '</td><td>' +
          esc(x.paid_at ? dt(x.paid_at) : '—') + (x.paid_at && x.status !== 'withdrawn' ? '<br><button class="acct-link" type="button" data-unpay="' + x.team_id + '" data-name="' + esc(x.team_name) + '">' + esc(T('evUnpay')) + '</button>' : '') + '</td><td>' + esc(/confirmed|withdrawn/.test(x.status) ? '' : T(READY[x.ready_problem] || (x.paid_at ? 'tmRdSoon' : 'tmRdNotPaid'))) +
          (x.status !== 'withdrawn' && terms[x.team_id] ? (x.status === 'confirmed' ? '' : '<br>') + '<button class="acct-link" type="button" data-withdraw="' + x.team_id + '" data-name="' + esc(x.team_name) + '">' + esc(T('evWithdraw')) + '</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="acct-muted">' + esc(T('evNoTeams')) + '</p>';
  }

  // ---------- who is in a team, and the list to take to the venue ----------
  function tel(n) { return n ? '<a href="tel:' + esc(String(n).replace(/[^+\d]/g, '')) + '">' + esc(n) + '</a>' : '—'; }
  function person(id) { return (window.ocAdmin && ocAdmin.player(id)) || {}; }
  function emergency(p, plain) { var who = [p.emergency_name, p.emergency_relationship].filter(Boolean).join(', '); return who || p.emergency_phone ? esc(who) + (who ? '<br>' : '') + (plain ? esc(p.emergency_phone || '—') : tel(p.emergency_phone)) : ''; }
  var WHY = { id_not_checked: 'tmWhyId', photo_not_approved: 'tmWhyPhoto', guardian_required: 'tmWhyGuardian', gender: 'tmWhyGender', too_old: 'tmWhyTooOld', too_young: 'tmWhyTooYoung', level: 'tmWhyLevel',
    level_not_allowed: 'tmWhyNotAllowed', bksp: 'tmWhyBksp', banned: 'tmWhyBanned', level_missing: 'tmWhyLevelMissing', profile_incomplete: 'tmWhyProfile' };
  async function squad(b) {
    var row = b.closest('tr'), next = row.nextElementSibling;
    if (next && next.classList.contains('ev-squad')) { next.remove(); b.setAttribute('aria-expanded', 'false'); b.textContent = T('evShowSquad'); return; }
    if (b.dataset.busy) return; b.dataset.busy = '1';
    var r = await db.rpc('team_roster', { p_team: b.dataset.squad }); delete b.dataset.busy;
    if (r.error) { msg(err(r.error)); return; }
    b.setAttribute('aria-expanded', 'true'); b.textContent = T('evHideSquad');
    row.insertAdjacentHTML('afterend', '<tr class="ev-squad"><td colspan="7"><ul>' + (r.data || []).map(function (x) {
      var p = person(x.player_id);
      return '<li><div><button class="acct-link" type="button" data-squad-look="' + esc(x.player_id) + '">' + esc(p.legal_name || x.name) + '</button> <span class="acct-hint">' + esc(x.player_code || '') + (x.status === 'requested' ? ' · ' + esc(T('tmRequested')) : '') + '</span><br><span class="acct-hint">' + esc(x.problem ? T(WHY[x.problem] || 'tmWhyProfile') : T('tmPlayerOk')) + '</span></div><div>' + tel(p.phone) + '</div></li>';
    }).join('') + '</ul></td></tr>');
  }
  async function pages(make) {   // the database hands out 1,000 rows at a time
    for (var all = [], from = 0; ; from += 1000) { var r = await make().range(from, from + 999); if (r.error) throw r.error; all = all.concat(r.data || []); if ((r.data || []).length < 1000) return all; }
  }
  async function sheet(id, b) {
    if (b.dataset.busy) return; b.dataset.busy = '1';
    var ev = events.find(function (x) { return x.id === id; }) || {};
    msg(T('evSheetWait'), 'info');
    try {
      var teams = await pages(function () { return db.from('teams').select('id, name, captain_id, coach_name, category_id, status').eq('event_id', id).eq('status', 'confirmed').order('name').order('id'); });
      if (!teams.length) { msg(T('evSheetNone'), 'info'); return; }
      var mem = await pages(function () { return db.from('team_members').select('team_id, player_id').eq('event_id', id).eq('status', 'approved').order('team_id').order('player_id'); });
      var cats = {}; (ev.event_categories || []).forEach(function (c) { cats[c.id] = c.name; });
      teams.sort(function (a, c) { return String(cats[a.category_id]).localeCompare(String(cats[c.category_id])) || a.name.localeCompare(c.name); });
      var old = document.getElementById('evSheetBox'); if (old) old.remove();
      var html = teams.map(function (tm) {
        var list = mem.filter(function (m) { return m.team_id === tm.id; }).map(function (m) { return person(m.player_id); }).filter(function (p) { return p.id; })
          .sort(function (a, c) { return (c.id === tm.captain_id) - (a.id === tm.captain_id) || String(a.legal_name).localeCompare(String(c.legal_name)); });
        return '<section class="sheet-team"><h3>' + esc(tm.name) + ' <small>' + esc(cats[tm.category_id] || '') + (tm.coach_name ? ' · ' + esc(T('tmCoach') + ': ' + tm.coach_name) : '') + '</small></h3><table><thead><tr><th></th><th>' + esc(T('aqProfilePhoto')) + '</th><th>' + esc(T('colName')) + '</th><th>' + esc(T('colAge')) + '</th><th>' + esc(T('colPhone')) + '</th><th>' + esc(T('secEmergency')) + '</th></tr></thead><tbody>' +
          list.map(function (p) {
            return '<tr><td><span class="sheet-tick"></span></td><td><span class="sheet-photo"' + (p.avatar_version ? ' data-sheet-photo="' + p.id + '" data-v="' + Number(p.avatar_version) + '"' : '') + '></span></td><td><strong>' + esc(p.legal_name || '—') + '</strong><br>' + esc(p.player_code || '') + (p.id === tm.captain_id ? ' · ' + esc(T('thCaptain')) : '') +
              '</td><td>' + esc(ocAge(p.date_of_birth) == null ? '—' : ocAge(p.date_of_birth)) + '</td><td>' + esc(p.phone || '—') + '</td><td>' + (emergency(p, true) || '<em>' + esc(T('lkNoEmergency')) + '</em>') + '</td></tr>';
          }).join('') + '</tbody></table></section>';
      }).join('');
      document.body.insertAdjacentHTML('beforeend', '<div id="evSheetBox" class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(T('evSheet')) + '" tabindex="-1"><div class="sheet-bar"><button class="acct-btn acct-btn-small" type="button" data-sheet-print>' + esc(T('evSheetPrint')) + '</button> <button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-sheet-close>' + esc(T('adminClose')) + '</button></div><h2>' + esc(ev.name || '') + '</h2><p>' + esc([ev.starts_on && showDay(ev.starts_on), ev.venue].filter(Boolean).join(' · ')) + '</p><p>' + esc(T('evSheetPrivate')) + '</p>' + html + '</div>');
      var box = document.getElementById('evSheetBox'); document.documentElement.classList.add('has-sheet'); box.focus();
      box.addEventListener('click', function (e) { if (e.target.closest('[data-sheet-print]')) window.print(); if (e.target.closest('[data-sheet-close]')) shut(); });
      box.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') shut();
        if (e.key === 'Tab') { var f = box.querySelectorAll('button'), first = f[0], last = f[f.length - 1]; if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
      });
      function shut() { box.remove(); document.documentElement.classList.remove('has-sheet'); b.focus(); }
      var todo = Array.prototype.slice.call(box.querySelectorAll('[data-sheet-photo]'));   // a few at a time
      await Promise.all([1, 2, 3, 4, 5, 6].map(async function () {
        for (var el; (el = todo.shift());) { var u = await ocAdmin.photo(el.dataset.sheetPhoto, el.dataset.v); if (u) { var i = document.createElement('img'); i.alt = ''; i.src = u; el.appendChild(i); } }
      }));
      msg('');
    } catch (e) { msg(err(e)); } finally { delete b.dataset.busy; }
  }

  async function payments() {
    var panel = document.querySelector('[data-qpanel="payments"]'); if (!panel) return;
    var r = await db.rpc('admin_payment_queue');
    var rows = r.error ? [] : (r.data || []);
    var n = $('#aqPaymentsN'); if (n) n.textContent = rows.length;
    var tot = ['#aqIdsN', '#aqPhotosN', '#aqClaimsN', '#aqPaymentsN', '#aqStoriesN'].reduce(function (a, q) { var el = $(q); return a + (el ? Number(el.textContent) || 0 : 0); }, 0);
    var badge = $('#aqCount'); if (badge) { badge.textContent = tot ? T('aqWaitingN', { n: tot }) : T('aqNone'); badge.className = 'acct-badge ' + (tot ? 'is-wait' : 'is-ok'); }
    panel.innerHTML = rows.length ? '<div class="acct-field"><label for="payMatch">' + esc(T('bkMatchLabel')) + '</label><textarea class="acct-input" id="payMatch" rows="3" autocomplete="off" spellcheck="false" aria-describedby="payMatchHint">' + esc(pasted) + '</textarea><p class="acct-hint" id="payMatchHint">' + esc(T('bkMatchHint')) + '</p></div>' + rows.map(function (p) {
      return '<article class="adm-qitem" data-pay="' + p.payment_id + '" data-txid="' + esc(p.txid) + '" data-amount="' + p.amount + '" data-ask="' + esc(T('evPayOkConfirm', { team: p.team_name, amount: money(p.amount), txid: p.txid })) + '"><div class="adm-qbody"><p><strong>' + esc(p.team_name) + '</strong> · ' + esc(p.event_name) + ' · ' + esc(p.category) + '</p>' +
        '<p>' + esc(T('evTxid')) + ': <code class="adm-idnum">' + esc(p.txid) + '</code> · ' + esc(money(p.amount)) + (p.from_last4 ? ' · ' + esc(T('evFrom', { d: p.from_last4 })) : '') + '</p>' +
        '<div class="adm-match" role="status"></div><p class="acct-hint">' + esc(T('evPayHint')) + ' · ' + esc(dt(p.submitted_at)) + '</p>' +
        '<div class="adm-qbtns"><button class="acct-btn acct-btn-small" type="button" data-pay-ok>' + esc(T('evPayOk')) + '</button><button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-pay-no>' + esc(T('evPayNo')) + '</button></div><div class="adm-qmsg"></div></div></article>';
    }).join('') : '<p class="acct-muted">' + esc(T('aqNone')) + '</p>';
    match();
  }
  // text copied from the bKash app: says for each payment if it is there. A person still decides.
  var pasted = '';
  function match() {
    document.querySelectorAll('[data-qpanel="payments"] [data-txid]').forEach(function (a) {
      var r = pasted.trim() ? ocBkash.find(pasted, a.dataset.txid, a.dataset.amount) : '', v = { amount: money(a.dataset.amount) };
      a.querySelector('.adm-match').innerHTML = !r ? '' : '<p class="acct-msg acct-msg-' + (r === 'ok' ? 'ok' : r === 'amount' ? 'error' : 'info') + '">' + esc(T(r === 'ok' ? 'bkMatchOk' : r === 'amount' ? 'bkMatchAmount' : 'bkMatchNone', v)) + '</p>';
    });
  }
  document.addEventListener('input', function (e) { if (e.target.id === 'payMatch') { pasted = e.target.value; match(); } });

  document.addEventListener('DOMContentLoaded', function () {
    if (!$('#admEvents') || typeof ocClient !== 'function') return;
    db = ocClient(); if (!db) return;
    var started = false, wait = setInterval(function () {
      var app = $('#admApp'); if (!app || app.hidden || started) return;
      started = true; clearInterval(wait); load(); payments();
    }, 400);
    document.addEventListener('oc:language', function () { if (started) { render(); payments(); } });
    $('#evNew').addEventListener('click', function () {
      if ($('#evNewForm')) return;
      var d = document.createElement('div'); d.id = 'evNewForm'; d.className = 'ev-item'; d.innerHTML = eventForm(null);
      $('#evList').prepend(d);
    });
    $('#admEvents').addEventListener('click', async function (e) {
      var item = e.target.closest('.ev-item'), id = item && item.dataset.id;
      if (e.target.closest('[data-ev-open]')) { openEv = openEv === id ? null : id; render(); }
      if (e.target.closest('[data-ev-cancel]')) { if (item.id === 'evNewForm') item.remove(); else { item.querySelector('.ev-form').reset(); render(); } }
      var del = e.target.closest('[data-cat-del]');
      if (del && window.confirm(T('evRemoveConfirm'))) { var r = await db.from('event_categories').delete().eq('id', del.dataset.catDel); if (r.error) msg(err(r.error)); else load(); }
      var ce = e.target.closest('[data-cat-edit]');
      if (ce) {
        var evt = events.find(function (x) { return x.id === id; }), cat = evt && evt.event_categories.find(function (x) { return x.id === ce.dataset.catEdit; }), cf = $('.cat-form', item);
        if (cat && cf) { cf.outerHTML = catForm(id, cat); $('.cat-form [name=name]', item).focus(); }
      }
      var wd = e.target.closest('[data-withdraw]');
      if (wd && window.confirm(T('evWithdrawConfirm', { team: wd.dataset.name }))) { var w = await db.rpc('withdraw_team', { p_team: wd.dataset.withdraw }); if (w.error) msg(err(w.error)); else { msg(T('evSaved'), 'ok'); loadTeams(id); } }
      var sq = e.target.closest('[data-squad]'); if (sq) squad(sq);
      var sl = e.target.closest('[data-squad-look]'); if (sl && window.ocAdmin) ocAdmin.look(sl.dataset.squadLook);
      var sh = e.target.closest('[data-ev-sheet]'); if (sh) sheet(id, sh);
      var due = e.target.closest('[data-due]'); if (due) deadlineForm(due);
      if (e.target.closest('[data-due-cancel]')) e.target.closest('form').remove();
      if (e.target.closest('[data-due-general]')) saveDeadline(e.target.closest('form'), null);
      var bk = e.target.closest('[data-back]');
      if (bk && window.confirm(T('evGiveBackConfirm', { team: bk.dataset.name }))) { var g = await db.rpc('admin_restore_team', { p_team: bk.dataset.back }); if (g.error) msg(err(g.error)); else { msg(T('evGivenBack', { team: bk.dataset.name }), 'ok'); loadTeams(id); } }
      var up = e.target.closest('[data-unpay]');
      if (up && window.confirm(T('evUnpayConfirm', { team: up.dataset.name }))) { var u = await db.rpc('admin_undo_payment', { p_team: up.dataset.unpay }); if (u.error) msg(err(u.error)); else { msg(T('evUnpaid', { team: up.dataset.name }), 'ok'); loadTeams(id); payments(); } }
      if (e.target.closest('[data-ev-confirm]')) { var c = await db.rpc('confirm_ready_teams'); if (c.error) msg(err(c.error)); else { msg(T('evConfirmed', { n: c.data || 0 }), 'ok'); loadTeams(id); } }
      if (e.target.closest('[data-ev-release]') && window.confirm(T('evReleaseConfirm'))) { var rl = await db.rpc('release_unpaid_teams'); if (rl.error) msg(err(rl.error)); else { msg(T('evReleased', { n: rl.data || 0 }), 'ok'); loadTeams(id); } }
    });
    $('#admEvents').addEventListener('change', async function (e) {
      if (!e.target.classList.contains('ev-status')) return;
      var id = e.target.closest('.ev-item').dataset.id;
      var cur = events.find(function (x) { return x.id === id; });
      var need = [];
      if (e.target.value === 'open' && cur) {
        if (cur.fee_bdt == null && (cur.event_categories || []).some(function (c) { return !c.fee_bdt; })) need.push(T('evFeeNeed'));   // each category's own fee, or one for all (036)
        if (!cur.starts_on) need.push(T('evStarts'));   // the last day to pay follows from it (037)
        if ('pay_by' in cur && !cur.pay_by) need.push(T('evPayBy'));
        if (!cur.payment_number) need.push(T('evPayNumber'));
        if (!(cur.event_categories || []).length) need.push(T('evNeedCat'));
      }
      if (need.length) { e.target.value = cur.status; msg(T('evNeedMore', { list: need.join(', ') })); return; }
      var r = await db.from('events').update({ status: e.target.value }).eq('id', id);
      if (r.error) { msg(err(r.error)); load(); } else { if (cur) cur.status = e.target.value; msg(T('evSaved'), 'ok'); }
    });
    $('#admEvents').addEventListener('submit', function (e) { e.preventDefault(); once(e.target, function () { return save(e.target); }); });
    async function save(f) {
      if (f.classList.contains('ev-form')) {
        var v = function (n) { return f.elements[n].value.trim(); };
        if (!v('name')) { msg(T('evNeedName')); return; }
        if (v('payment_number') && !/^01[3-9]\d{8}$/.test(v('payment_number'))) { msg(T('evBadNumber')); return; }
        var was = events.find(function (x) { return x.id === f.dataset.ev; });
        if (was && was.status === 'open' && !v('starts_on')) { msg(T('evNeedMore', { list: T('evStarts') })); return; }   // the last day to pay follows from it (037)
        if (v('pay_by') && v('starts_on') && v('pay_by') > lastPayDay(v('starts_on'))) { msg(T('evErrLastDay', { last: showDay(lastPayDay(v('starts_on'))) })); return; }
        var row = { name: v('name'), sport: v('sport'), starts_on: v('starts_on') || null, ends_on: v('ends_on') || null, venue: v('venue') || null,
          registration_opens_at: iso(v('registration_opens_at')), registration_closes_at: iso(v('registration_closes_at')),
          price_early: num(v('price_early')), early_until: iso(v('early_until')), fee_bdt: num(v('fee_bdt')), pay_by: endOf(v('pay_by')), late_fee_per_day: num(v('late_fee_per_day')) || 0,
          price_late: null, late_from: null, payment_number: v('payment_number') || null };
        var r;
        if (f.dataset.ev) r = await db.from('events').update(row).eq('id', f.dataset.ev);
        else { row.slug = (v('name').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36)).slice(0, 40).replace(/^-+/, ''); if (row.slug.length < 3) row.slug = 'event-' + Date.now().toString(36); row.status = 'draft'; r = await db.from('events').insert(row); }
        if (r.error) { msg(err(r.error)); return; }
        msg(T('evSaved'), 'ok'); var nf = $('#evNewForm'); if (nf && nf.contains(f)) nf.remove(); await load(f);
      }
      if (f.classList.contains('ev-dueform')) {
        if (!f.elements.at.value) { f.querySelector('.tm-msg').innerHTML = '<p class="acct-msg acct-msg-error">' + esc(T('evErrPast')) + '</p>'; return; }
        var ev = events.find(function (x) { return x.id === openEv; });
        if (ev && ev.starts_on && f.elements.at.value > lastPayDay(ev.starts_on)) { f.querySelector('.tm-msg').innerHTML = '<p class="acct-msg acct-msg-error">' + esc(T('evErrLastDay', { last: showDay(lastPayDay(ev.starts_on)) })) + '</p>'; return; }
        await saveDeadline(f, endOf(f.elements.at.value));
      }
      if (f.classList.contains('cat-form')) {
        var g = function (n) { return f.elements[n].value.trim(); };
        if (!g('name')) { msg(T('evNeedCatName')); return; }
        // the name alone stops nobody: "U19" without an oldest age lets a 25-year-old in
        var under = /\bu-?\s?(\d{1,2})\b/i.exec(g('name'));
        if (under && !g('max_age')) { msg(T('evNeedMaxAge', { u: under[1] })); f.elements.max_age.focus(); return; }
        var cr = { event_id: f.dataset.ev, name: g('name'), gender: g('gender'), max_age: num(g('max_age')), team_slots: num(g('team_slots')),
          min_players: num(g('min_players')) || 6, max_players: num(g('max_players')) || 12, special_role: g('special_role') || null,
          max_special: g('special_role') ? num(g('max_special')) : null, allowed_levels: g('levels') ? g('levels').split(',') : null };
        if (g('fee_bdt') || f.dataset.cat) cr.fee_bdt = num(g('fee_bdt'));
        var r2 = f.dataset.cat ? await db.from('event_categories').update(cr).eq('id', f.dataset.cat) : await db.from('event_categories').insert(cr);
        if (r2.error) { msg(err(r2.error)); return; }
        msg(T('evSaved'), 'ok'); await load(f);
      }
    }
    document.addEventListener('click', async function (e) {
      var item = e.target.closest('[data-pay]'); if (!item) return;
      var ok = !!e.target.closest('[data-pay-ok]'), no = !!e.target.closest('[data-pay-no]'); if (!ok && !no) return;
      if (!window.confirm(ok ? item.dataset.ask : T('evPayNoConfirm'))) return;
      var r = await db.rpc('admin_decide_payment', { p_payment: item.dataset.pay, p_received: ok, p_note: null });
      if (r.error) { item.querySelector('.adm-qmsg').innerHTML = '<p class="acct-msg acct-msg-error">' + esc(err(r.error)) + '</p>'; return; }
      payments(); if (openEv) loadTeams(openEv);
    });
  });
})();
