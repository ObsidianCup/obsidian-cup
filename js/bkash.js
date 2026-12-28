// bKash help (28 Dec 2026): the picture guide for captains, and finding the transaction ID in
// a bKash message. Used by js/account-team.js and js/admin-events.js. The message is read on
// the phone only: nothing but the transaction ID is sent to the database.
(function () {
  'use strict';
  function esc(s) { return typeof ocEscape === 'function' ? ocEscape(s == null ? '' : String(s)) : String(s == null ? '' : s); }
  function T(k, v) { return typeof t === 'function' ? t(k, v) : k; }
  function plain(n) { return String(Math.round(Number(n) || 0)); }
  function taka(n) { return '৳' + Number(n).toLocaleString(typeof ocLang === 'function' && ocLang() === 'bn' ? 'bn-BD' : 'en-IN'); }

  // "Send Money Tk 1,000.00 to 01712345678 successful. Ref T-ABC234. Fee Tk 5.00. Balance Tk 20.00. TrxID 9AB3KD82LQ at 28/12/2026 14:05"
  function read(text) {
    text = String(text || '');
    var id = /Tr(?:x|ansaction)\s*ID\s*[:#-]?\s*([A-Z0-9]{8,12})\b/i.exec(text);
    if (!id) return null;
    var sent = /(?:Send Money|Payment)[^.]*?Tk\.?\s*([\d,]+(?:\.\d+)?)\s+to\s+([^.]*?)\s*(?:successful|\.)/i.exec(text);
    var to = sent && /01[3-9]\d{8}/.exec(sent[2].replace(/[\s-]/g, ''));
    return { txid: id[1].toUpperCase(), amount: sent ? Number(sent[1].replace(/,/g, '')) : null, to: to ? to[0] : '' };
  }
  // what to tell the captain about a pasted message; [kind, text]
  function check(m, price, number) {
    if (m.to && number && m.to !== number) return ['error', T('bkWrongNumber', { to: m.to, number: number })];
    if (m.amount != null && m.amount < price) return ['error', T('bkTooLittle', { amount: taka(m.amount), price: taka(price) })];
    return ['ok', T('bkFound', { id: m.txid })];
  }
  // organisers: is this payment in the text copied from the bKash app or statement?
  function find(text, txid, amount) {
    var up = String(text || '').toUpperCase(), at = up.indexOf(txid); if (at < 0) return 'none';
    // the amount has to stand in the same entry: between the transaction IDs around this one
    var near = up.slice(Math.max(0, at - 220), at + txid.length + 220);
    var nums = (near.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(function (x) { return Number(x.replace(/,/g, '')); });
    return nums.indexOf(Number(amount)) >= 0 ? 'ok' : 'amount';
  }

  // small drawings of a phone, made of plain boxes; the words beside them say the same
  function phone(inside) { return '<div class="bk-phone" aria-hidden="true"><div class="bk-screen">' + inside + '</div></div>'; }
  function box(label, value, on) { return '<div class="bk-box' + (on ? ' is-on' : '') + '"><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>'; }
  // m = the team's row: price, payment_number, join_code
  function guide(m, copyBtn) {
    var way = typeof SITE_CONFIG !== 'undefined' && SITE_CONFIG.bkashWay === 'payment' ? 'bkPayment' : 'bkSend', num = m.payment_number, code = m.join_code || '', nice = num.slice(0, 5) + '\u2011' + num.slice(5);
    var row = function (label, show, copy, key) { return '<div class="bk-row"><dt>' + esc(T(label)) + '</dt><dd>' + esc(show) + '</dd>' + copyBtn(copy, key) + '</div>'; };
    var tiles = '<div class="bk-tiles"><i class="is-on">' + esc(T(way + 'Tile')) + '</i><i></i><i></i><i></i></div>';
    var steps = [
      [tiles, T(way + '1')],
      [box(T('bkNumber'), num, true) + '<div class="bk-line"></div><div class="bk-line"></div>', T('bk2', { number: nice })],
      [box(T('bkAmount'), '৳' + plain(m.price), true) + box(T('bkRef'), code, true), T('bk3', { amount: taka(m.price), code: code.replace('-', '\u2011') })],
      ['<div class="bk-pin"><i></i><i></i><i></i><i></i><i></i></div><div class="bk-hold"><i></i></div>', T('bk4')],
      ['<div class="bk-sms"><span>TrxID</span><b>9AB3KD82LQ</b></div>', T('bk5')]
    ];
    // the line that matters most for safety stands on its own, under the pictures
    var pin = '<p class="bk-pinnote">' + esc(T('bkPin')) + '</p>';
    return '<dl class="bk-rows">' + row('bkNumber', nice, num, 'tmCopyNumber') + row('bkAmount', taka(m.price), plain(m.price), 'bkCopyAmount') + row('bkRef', code, code, 'tmCopyCode') + '</dl>' +
      '<p class="acct-visually-hidden" role="status" data-copied></p><p class="acct-hint">' + esc(T('bkFee')) + '</p>' +
      '<h4 class="tm-sub">' + esc(T('bkHow')) + '</h4><ol class="bk-steps">' + steps.map(function (s, i) { return '<li>' + phone(s[0]) + '<div><strong>' + esc(T('bkStep', { n: typeof ocLang === 'function' && ocLang() === 'bn' ? (i + 1).toLocaleString('bn-BD') : i + 1 })) + '</strong><p>' + esc(s[1]) + '</p></div></li>'; }).join('') + '</ol>' + pin;
  }
  window.ocBkash = { read: read, check: check, find: find, guide: guide };
})();
