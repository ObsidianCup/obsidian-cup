// The team dashboard's extra parts (28 Dec 2026): how far the team is, what to do now,
// the tournament, the rules and the team lists. js/account-team.js puts them on the page.
// The rules are read from pages/rules.html when somebody opens them, so there is only one
// copy of every rule on the site.
(function () {
  'use strict';
  function esc(s) { return typeof ocEscape === 'function' ? ocEscape(s == null ? '' : String(s)) : String(s == null ? '' : s); }
  function T(k, v) { return typeof t === 'function' ? t(k, v) : k; }
  function bn() { return typeof ocLang === 'function' && ocLang() === 'bn'; }
  function num(n) { return bn() ? Number(n).toLocaleString('bn-BD', { useGrouping: false }) : String(n); }
  var MAY_FIX = { profile_incomplete: 1, level_missing: 1, id_not_checked: 1, photo_not_approved: 1, guardian_required: 1 };   // the player can do something about these
  var RULES = { play: [1, 2, 3, 5], season: [4, 6, 7, 11, 12, 13] };   // rule-<n> on pages/rules.html
  var opened = {}, rulesDoc = null;   // what was open stays open when the page is drawn again

  // whole days are counted in Dhaka, wherever the phone is
  function today() { return new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 10); }
  function shift(day, n) { return new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function daysTo(day) { return Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(today() + 'T00:00:00Z')) / 864e5); }
  function showDay(day) { return new Date(day + 'T00:00:00Z').toLocaleDateString(bn() ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  function showDays(a, b) {   // "21–22 January 2027"
    if (!b || b === a) return showDay(a);
    var f = new Intl.DateTimeFormat(bn() ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    return f.formatRange ? f.formatRange(new Date(a + 'T00:00:00Z'), new Date(b + 'T00:00:00Z')) : showDay(a) + ' – ' + showDay(b);
  }
  function over(m) { var e = m.info && m.info.events, last = (e && (e.ends_on || e.starts_on)) || m.starts_on; return !!(e && e.status === 'done') || !!(last && last < today()); }
  function ready(list) { return list.filter(function (r) { return r.status === 'approved' && !r.problem; }).length; }

  function count(m) {
    var d = m.starts_on ? daysTo(m.starts_on) : null;
    if (d == null || d < 0 || over(m)) return '';
    return '<p class="th-count">' + (d === 0 ? '<strong>' + esc(T('thToday')) + '</strong>' : '<strong>' + num(d) + '</strong> ' + esc(T(d === 1 ? 'thDayTo' : 'thDaysTo'))) + '</p>';
  }

  // four steps from a new team to a confirmed one
  function track(m, roster, me) {
    if (m.my_status === 'requested' || over(m)) return '';
    var ok = ready(roster), full = m.players >= m.min_players, wait = m.payment_status === 'waiting' && !m.paid_at;
    var self = roster.find(function (r) { return r.player_id === me; }) || {};
    var steps = [
      [full, T('thSquad'), T('thSquadN', { n: num(m.players), min: num(m.min_players) })],
      m.is_captain ? [full && ok === m.players, T('thReady'), T('thReadyN', { n: num(ok), all: num(m.players) })]
                   : [!self.problem, T('thYou'), T(self.problem ? 'thNotReady' : 'tmPlayerOk')],   // others' checks are the captain's to see
      [!!m.paid_at, T('thFee'), T(m.paid_at ? 'thFeePaid' : wait ? 'thFeeWait' : 'thFeeNot')],
      [m.status === 'confirmed', T('thPlace'), T(m.status === 'confirmed' ? 'tmStConfirmed' : m.status === 'waitlist' ? 'tmStWaitlist' : 'thPlaceNot')]
    ];
    return '<ol class="th-track">' + steps.map(function (s) {
      return '<li' + (s[0] ? ' class="is-done"' : '') + '><span class="th-dot" aria-hidden="true">' + (s[0] ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '') + '</span>' +
        '<span class="th-step"><strong>' + esc(s[1]) + '</strong><span>' + esc(s[2]) + '</span></span></li>';
    }).join('') + '</ol>';
  }

  function go(id, part, label) { return '<button class="acct-btn acct-btn-small" type="button" data-tm="go" data-to="' + part + '-' + id + '">' + esc(T(label)) + '</button>'; }
  // what this person can do now, most important first; status = the team's own line from account-team.js
  function todo(m, roster, me, why, status) {
    var out = [], self = roster.find(function (r) { return r.player_id === me; }) || {};
    if (over(m)) return [[T('thOver'), '<a class="acct-btn acct-btn-small" href="/pages/experiences.html">' + esc(T('thOverBtn')) + '</a>']];
    if (m.my_status === 'requested') return [[T('tmWaitingCaptain'), '']];
    if (m.is_captain && !m.paid_at && m.payment_status !== 'waiting' && (m.status === 'forming' || m.status === 'submitted')) out.push([T('tmRdNotPaid'), go(m.team_id, 'pay', 'thGoPay')]);
    if (self.problem) out.push([T('thYouNeed', { what: T(why[self.problem] || 'tmWhyProfile') }), MAY_FIX[self.problem] ? '<a class="acct-btn acct-btn-ghost acct-btn-small" href="#profile">' + esc(T('thGoProfile')) + '</a>' : '']);
    var asked = roster.filter(function (r) { return r.status === 'requested'; }).length;
    if (m.is_captain && asked) out.push([T(asked === 1 ? 'thAsked1' : 'thAsked', { n: num(asked) }), go(m.team_id, 'squad', 'thGoSquad')]);
    var left = roster.filter(function (r) { return r.status === 'approved' && r.problem && r.player_id !== me; }).length;
    if (m.is_captain && left) out.push([T(left === 1 ? 'thLeft1' : 'thLeft', { n: num(left) }), '<button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-tm="remind" data-name="' + esc(m.team_name) + '">' + esc(T('thRemind')) + '</button>']);
    out.push([status, '']);
    return out.filter(function (x) { return x[0]; });
  }
  function todoHtml(list) {
    if (!list.some(function (x) { return x[1]; })) return list.map(function (x) { return '<p class="tm-need">' + esc(x[0]) + '</p>'; }).join('');   // nothing to do: only how it stands
    return '<h3 class="tm-sub">' + esc(T('thNow')) + '</h3><ul class="th-todo">' + list.map(function (x) { return '<li><p class="tm-need">' + esc(x[0]) + '</p>' + x[1] + '</li>'; }).join('') + '</ul>';
  }
  function jump(id, parts) {
    return '<nav class="th-jump" aria-label="' + esc(T('thJump')) + '">' + parts.map(function (p) { return '<button type="button" data-tm="go" data-to="' + p[0] + '-' + id + '">' + esc(T(p[1])) + '</button>'; }).join('') + '</nav>';
  }

  // only what has been announced: a line without a value is left out
  function facts(m) {
    var i = m.info || {}, e = i.events || {}, c = i.event_categories || {}, rows = [];
    var start = e.starts_on || m.starts_on;
    if (start) rows.push([T(e.ends_on && e.ends_on !== start ? 'thDates' : 'thDate'), showDays(start, e.ends_on)]);
    if (e.venue) rows.push([T('thVenue'), e.venue]);
    rows.push([T('thCategory'), m.category + (c.max_age ? ' (' + T('thUpTo', { n: num(c.max_age) }) + ')' : '')]);
    rows.push([T('thSize'), T('thSizeN', { min: num(m.min_players), max: num(m.max_players) })]);
    if (c.special_role === 'libero' && c.max_special) rows.push([T('thLibero'), T('thUpToN', { n: num(c.max_special) })]);
    if (c.special_role === 'goalkeeper' && c.max_special) rows.push([T('thKeeper'), T('thUpToN', { n: num(c.max_special) })]);
    if (start) rows.push([T('thLock'), showDay(shift(start, -5))]);
    return '<dl class="th-facts">' + rows.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>';
  }

  function fold(key, title, body) {
    return '<details class="th-fold" data-fold="' + esc(key) + '"' + (opened[key] ? ' open' : '') + '><summary>' + esc(title) + '</summary><div class="th-body">' + (body || '<p class="acct-muted">' + esc(T('loading')) + '</p>') + '</div></details>';
  }
  function rules(m) {
    var futsal = m.info && m.info.events && m.info.events.sport === 'football', id = m.team_id;
    return '<p class="acct-muted">' + esc(T('thRulesLead')) + '</p>' +
      fold('match:' + (futsal ? 'f' : 'v') + ':' + id, T(futsal ? 'thRulesFutsal' : 'thRulesVolley')) + fold('play:' + id, T('thRulesPlay')) + fold('season:' + id, T('thRulesSeason')) +
      '<div class="tm-actions">' + '<a class="acct-btn acct-btn-small" href="/assets/rules/obsidian-cup-rules' + (bn() ? '-bn' : '') + '.pdf">' + esc(T('thPdf')) + '</a>' +   // built by scripts/build_rules_pdf.py
      '<a class="acct-btn acct-btn-ghost acct-btn-small" href="/pages/rules.html">' + esc(T('thAllRules')) + '</a></div>';
  }
  // the lists every team can read from 5 days before (Rules, "Team lists and complaints")
  function listsOpen(m) { return !!(m.starts_on && m.info && m.info.event_id && daysTo(m.starts_on) <= 5); }
  function lists(m) { return listsOpen(m) ? fold('lists:' + m.info.event_id + ':' + m.team_id, T('thLists')) : ''; }

  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  async function ruleHtml(nums) {
    if (!rulesDoc) {
      var r = await fetch('/pages/rules.html'); if (!r.ok) throw new Error('rules');
      rulesDoc = new DOMParser().parseFromString(await r.text(), 'text/html');
    }
    return nums.map(function (n) {
      var li = rulesDoc.getElementById('rule-' + n); if (!li) return '';
      li = li.cloneNode(true);
      li.querySelectorAll('[data-key]').forEach(function (el) {
        var key = el.getAttribute('data-key'); el.removeAttribute('data-key');
        var word = bn() && ((typeof OC_BN_TEXT !== 'undefined' && OC_BN_TEXT[norm(el.textContent)]) || (typeof TRANSLATIONS !== 'undefined' && TRANSLATIONS.bn[key]));
        if (word) el.textContent = word;
      });
      li.querySelectorAll('h2').forEach(function (h) { var x = document.createElement('h4'); x.textContent = h.textContent; h.replaceWith(x); });
      return '<section class="th-rule">' + li.innerHTML + '</section>';
    }).join('');
  }
  async function fill(d, db) {
    var k = d.dataset.fold.split(':'), box = d.querySelector('.th-body');
    if (d.dataset.full || !box) return;
    d.dataset.full = '1';
    try {
      if (k[0] === 'lists') {
        var r = await db.rpc('public_team_lists', { p_event: k[1] }); if (r.error) throw r.error;
        var last = '';
        box.innerHTML = (r.data || []).map(function (x) {
          var head = x.category !== last ? '<h4>' + esc(x.category) + '</h4>' : ''; last = x.category;
          return head + '<p class="th-list"><strong>' + esc(x.team_name) + '</strong><br>' + esc((x.players || []).join(', ')) + '</p>';
        }).join('') || '<p class="acct-muted">' + esc(T('thListsNone')) + '</p>';
      } else box.innerHTML = await ruleHtml(k[0] === 'match' ? [8, k[1] === 'f' ? 10 : 9] : RULES[k[0]]);
    } catch (e) {
      d.dataset.full = ''; box.innerHTML = '<p class="acct-msg acct-msg-error">' + esc(T(k[0] === 'lists' ? 'errDown' : 'thRulesFail')) + '</p>';
    }
  }
  // <details> do not bubble their toggle event: listen on the way down
  function watch(root, db) {
    root.addEventListener('toggle', function (e) {
      var d = e.target; if (!d.dataset || !d.dataset.fold) return;
      opened[d.dataset.fold] = d.open; if (d.open) fill(d, db);
    }, true);
  }
  window.ocTeamHub = { count: count, track: track, todo: todo, todoHtml: todoHtml, jump: jump, facts: facts, rules: rules, lists: lists, listsOpen: listsOpen, over: over, watch: watch, today: today, shift: shift };
})();
