// The team dashboard's extra parts (28 Dec 2026): the steps to a confirmed place,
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

  // "24 days to go, 21–22 January 2027"
  function count(m) {
    var e = (m.info && m.info.events) || {}, start = e.starts_on || m.starts_on, d = start ? daysTo(start) : null;
    if (d == null || d < 0 || over(m)) return '';
    return '<p class="th-count">' + (d === 0 ? '<strong>' + esc(T('thToday')) + '</strong>' : '<strong>' + num(d) + ' ' + esc(T(d === 1 ? 'thDayTo' : 'thDaysTo')) + '</strong>') + '<span>' + esc(showDays(start, e.ends_on)) + '</span></p>';
  }

  // The four steps to a confirmed place. Each step says how it stands and holds its own
  // button; only the first thing to do gets a filled button.
  // What a player still has to do about their own photo and ID: [what to do, does the profile button help]
  function own(problem, me, why) {
    if (problem === 'id_not_checked') return !me.avatar_version ? ['thMePhotoAdd', true] : me.id_sent ? ['thMeIdWait', false] : ['thMeIdSend', true];
    if (problem === 'photo_not_approved') return me.avatar_version ? ['thMePhotoWait', false] : ['thMePhotoOnly', true];
    if (problem === 'guardian_required') return ['thMeParent', true];
    return [why[problem] || 'tmWhyProfile', !!MAY_FIX[problem]];
  }
  // x = { me: the player's own photo and ID, why: texts for a player's problem, need: the team's own line, link: the team link, fee: text for step 3 }
  function steps(m, roster, me, x) {
    if (over(m)) return line(T('thOver'), '<a class="acct-btn acct-btn-ghost acct-btn-small" href="/pages/experiences.html">' + esc(T('thOverBtn')) + '</a>');
    var mine = x.me || {};
    if (m.my_status === 'requested') {
      var miss = !mine.verified_at ? 'id_not_checked' : !mine.photo_ok ? 'photo_not_approved' : '', o = miss ? own(miss, mine, x.why) : ['thWaitReady', false];
      return line(T('tmWaitingCaptain'), '<p class="th-soft">' + esc(T('thWaitHow')) + '</p>') + (x.me ? '<div class="th-line"><p>' + esc(T('thWaitNext')) + '</p><p class="th-soft">' + esc(T(o[0])) + '</p>' +
        (o[1] ? '<a class="acct-btn acct-btn-small" href="#profile">' + esc(T('thGoProfile')) + '</a>' : '') + '</div>' : '');
    }
    var self = roster.find(function (r) { return r.player_id === me; }) || {};
    var name = ' data-name="' + esc(m.team_name) + '"', main = '', all = m.players, ok = ready(roster), full = all >= m.min_players;
    function btn(text, attrs, tag) { var first = !main; main = 'x'; return '<' + (tag || 'button type="button"') + ' class="acct-btn acct-btn-small' + (first ? '' : ' acct-btn-ghost') + '" ' + attrs + '>' + esc(T(text)) + '</' + (tag || 'button') + '>'; }
    if (m.status === 'confirmed') return line(T('tmAllSet'), '', true);
    // the fee is what a place depends on, so its button is the filled one; made first, shown third
    var pay = m.is_captain && !m.paid_at && !x.notYet && m.payment_status !== 'waiting' && (m.status === 'forming' || m.status === 'submitted') ? btn('thGoPay', 'data-tm="go" data-to="pay-' + m.team_id + '"') : '';
    var how = m.is_captain && !full && x.link ? '<div class="th-how"><p>' + esc(T('thAddTitle')) + '</p><ol><li>' + ['thAdd1', 'thAdd2', 'thAdd3'].map(function (k) { return esc(T(k)); }).join('</li><li>') + '</li></ol></div>' : '';
    var todo = self.problem ? own(self.problem, mine, x.why) : null;
    var list = [
      [full, T('thS1', { min: num(m.min_players) }), [T(all === 1 ? 'thS1one' : 'thS1n', { n: num(all) })],
        m.is_captain && !full && x.link ? btn('thShareLink', 'data-tm="share" data-link="' + esc(x.link) + '"' + name) : '', how],
      m.is_captain && !self.problem
        ? [full && ok === all, T('thS2'), [T('thS2n', { n: num(ok), all: num(all) }), all > ok ? T('thS2how') : ''], all > ok ? btn('thRemind', 'data-tm="remind"' + name) : '']
        : [!todo, T(!todo || /^(id_not|photo_not|guardian)/.test(self.problem) ? 'thS2id' : 'thS2me'), [todo ? T(todo[0]) : ''], todo && todo[1] ? btn('thGoProfile', 'href="#profile"', 'a') : ''],
      [!!m.paid_at, T('thS3'), [m.paid_at ? '' : x.fee], pay]
    ];
    list.push([false, T('thS4'), [m.status === 'waitlist' || list.every(function (s) { return s[0]; }) ? x.need : T('thS4auto')], '']);
    return '<h3 class="tm-sub">' + esc(T('thSteps')) + '</h3><ol class="th-steps">' + list.map(function (s, i) {
      return '<li' + (s[0] ? ' class="is-done"' : '') + '><span class="th-dot" aria-hidden="true">' + (s[0] ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : num(i + 1)) + '</span>' +
        '<div class="th-step"><strong>' + esc(s[1]) + (s[0] ? '<span class="acct-visually-hidden">: ' + esc(T('thDone')) + '</span>' : '') + '</strong>' + s[2].filter(Boolean).map(function (t2) { return '<p>' + esc(t2) + '</p>'; }).join('') + (s[4] || '') + s[3] + '</div></li>';
    }).join('') + '</ol>';
  }
  // players who ask to join: the captain sees who, and answers right there
  function requests(m, roster, why) {
    var list = m.is_captain && !over(m) ? roster.filter(function (r) { return r.status === 'requested'; }) : [];
    if (!list.length) return '';
    return '<section class="acct-card th-asks">' + list.map(function (r) {
      var p = ' data-p="' + r.player_id + '"', who = ' aria-label="';
      return '<div class="th-ask"><p><strong>' + esc(T('thWants', { name: r.name })) + '</strong><span>' + esc(r.player_code || '') + (r.problem ? ' · ' + esc(T(why[r.problem] || 'tmWhyProfile')) : '') + '</span></p><div class="tm-actions">' +
        '<button class="acct-btn acct-btn-small" type="button" data-tm="accept"' + p + who + esc(T('thAdd') + ': ' + r.name) + '">' + esc(T('thAdd')) + '</button>' +
        '<button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-tm="decline"' + p + who + esc(T('tmDecline') + ': ' + r.name) + '">' + esc(T('tmDecline')) + '</button></div></div>';
    }).join('') + '<p class="acct-hint">' + esc(T('thWantsHint')) + '</p></section>';
  }
  function line(text, more, good) { return '<div class="th-line' + (good ? ' is-good' : '') + '"><p>' + esc(text) + '</p>' + (more || '') + '</div>'; }

  // only what has been announced: a line without a value is left out
  function facts(m) {
    var i = m.info || {}, e = i.events || {}, c = i.event_categories || {}, rows = [];
    var start = e.starts_on || m.starts_on;
    if (start) rows.push([T(e.ends_on && e.ends_on !== start ? 'thDates' : 'thDate'), showDays(start, e.ends_on)]);
    if (e.venue) rows.push([T('thVenue'), e.venue, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(e.venue)]);
    rows.push([T('thCategory'), m.category + (c.max_age ? ' (' + T('thUpTo', { n: num(c.max_age) }) + ')' : '')]);
    rows.push([T('thSize'), T('thSizeN', { min: num(m.min_players), max: num(m.max_players) })]);
    if (c.special_role === 'libero' && c.max_special) rows.push([T('thLibero'), T('thUpToN', { n: num(c.max_special) })]);
    if (c.special_role === 'goalkeeper' && c.max_special) rows.push([T('thKeeper'), T('thUpToN', { n: num(c.max_special) })]);
    if (start) rows.push([T('thLock'), showDay(shift(start, -5))]);
    return '<dl class="th-facts">' + rows.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + (r[2] ? '<a href="' + esc(r[2]) + '" target="_blank" rel="noopener">' + esc(r[1]) + '</a>' : esc(r[1])) + '</dd></div>'; }).join('') + '</dl>';
  }

  // one row that opens in place; side = the short answer, so most people need not open it
  function fold(key, title, body, side, id) {
    return '<details class="th-fold" data-fold="' + esc(key) + '"' + (id ? ' id="' + esc(id) + '"' : '') + (opened[key] ? ' open' : '') + '><summary><span class="th-name">' + esc(title) + '</span>' + (side ? '<span class="th-side">' + esc(side) + '</span>' : '') + '</summary><div class="th-body' + (body ? '' : ' th-text') + '">' + (body || '<p class="acct-muted">' + esc(T('loading')) + '</p>') + '</div></details>';
  }
  function rules(m) {
    var futsal = m.info && m.info.events && m.info.events.sport === 'football', id = m.team_id;
    return fold('match:' + (futsal ? 'f' : 'v') + ':' + id, T(futsal ? 'thRulesFutsal' : 'thRulesVolley')) + fold('play:' + id, T('thRulesPlay')) + fold('season:' + id, T('thRulesSeason')) +
      '<div class="tm-actions">' + '<a class="acct-btn acct-btn-ghost acct-btn-small" href="/assets/rules/obsidian-cup-rules' + (bn() ? '-bn' : '') + '.pdf">' + esc(T('thPdf')) + '</a>' +   // built by scripts/build_rules_pdf.py
      '<a class="acct-link" href="/pages/rules.html">' + esc(T('thAllRules')) + '</a></div>';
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
    if (d.dataset.full || !box || !box.classList.contains('th-text')) return;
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
  window.ocTeamHub = { count: count, steps: steps, requests: requests, fold: fold, facts: facts, rules: rules, lists: lists, listsOpen: listsOpen, over: over, watch: watch, today: today, shift: shift };
})();
