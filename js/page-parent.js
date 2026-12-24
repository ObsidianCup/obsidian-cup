// The parent's page (pages/parent.html#t=<secret>), database 032. A parent or
// guardian of a player under 18 agrees here, without an account. The secret is
// after the "#", so it never reaches the web host's logs. The database checks
// everything again; this page only asks and shows the answer.
(function () {
  'use strict';
  const BOXES = ['account', 'taking_part', 'health', 'emergency', 'coverage', 'contact', 'authority', 'media_feature'];
  const OPTIONAL = 'media_feature';
  const DOCS = ['privacy', 'participation', 'media', 'captain_declaration', 'payment'];
  const $ = id => document.getElementById(id);
  const token = (location.hash.match(/t=([0-9a-f]{32})/) || [])[1] || '';
  let db, child = '', message = null;

  // Bangla digits are fine to type; the database gets ordinary ones.
  const digits = s => String(s).replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).trim();
  function phoneOf(raw) {
    const s = digits(raw);
    const LP = window.libphonenumber;
    if (!LP) return /^\+?[0-9 ()-]{7,20}$/.test(s) ? s : null;
    try { const n = LP.parsePhoneNumberFromString(s.replace(/^00/, '+'), 'BD'); return n && n.isValid() ? n.number : null; } catch (e) { return null; }
  }
  function view(name) {
    document.querySelectorAll('[data-gcview]').forEach(v => { v.hidden = v.dataset.gcview !== name; });
  }
  function err(id, text) {
    $(id + 'Err').textContent = text || '';
    if (text) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid');
  }
  function formMsg(text) { $('gcFormMsg').innerHTML = text ? `<p class="acct-msg acct-msg-error">${ocEscape(text)}</p>` : ''; }

  // Words that carry the player's name, and everything else the language button changes.
  function words() {
    ocApplyText();
    const name = { name: child };
    document.querySelectorAll('[data-gclang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gclang === ocLang())));
    $('gcH1').textContent = t('gcPageTitle', name);
    $('gcIntro').textContent = t('gcPageIntro', name);
    $('gcSubmit').textContent = t('gcAgree', name);
    $('gcDocsNote').textContent = ocLang() === 'bn' ? t('gcDocsEnglish') : '';
    if (message) {
      $('gcMsgTitle').textContent = t(message.title, name);
      $('gcMsgBody').textContent = t(message.body, name);
      $('gcMsgMore').innerHTML = message.done
        ? `<p class="acct-muted">${ocEscape(t('gcDoneKeep'))}</p><p><a class="acct-link" href="legal.html?doc=guardian">${ocEscape(t('gcDoneText'))}</a></p>`
        : message.retry ? `<button class="acct-btn acct-btn-small" type="button" id="gcRetry">${ocEscape(t('gcRetry'))}</button>` : '';
      if (message.retry) $('gcRetry').addEventListener('click', start);
    }
  }
  function show(title, body, more) {
    message = Object.assign({ title, body }, more);
    words(); view('message');
    $('gcMsgTitle').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function build() {
    $('gcBoxes').innerHTML = BOXES.map(k => `<div class="gc-box">
      <label class="acct-check"><input type="checkbox" id="gcB_${k}" aria-describedby="gcB_${k}Err" />
        <span><strong data-t="gcBoxT_${k}"></strong> <span data-t="gcBox_${k}"></span></span></label>
      <span class="acct-err" id="gcB_${k}Err"></span></div>`).join('');
    $('gcDocs').innerHTML = DOCS.map(d => `<li><a href="legal.html?doc=${d}" target="_blank" rel="noopener" data-t="gcDoc_${d}"></a></li>`).join('');
    BOXES.forEach(k => $('gcB_' + k).addEventListener('change', () => err('gcB_' + k, '')));
    ['gcName', 'gcRel', 'gcPhone', 'gcYear'].forEach(id => $(id).addEventListener('input', () => err(id, '')));
    $('gcPhone').addEventListener('blur', () => { if ($('gcPhone').value.trim() && !phoneOf($('gcPhone').value)) err('gcPhone', t('gcErrPhone')); });
  }

  async function start() {
    message = null; view('loading');
    db = ocClient();
    if (!token) { show('gcClosedTitle', 'gcClosedBody'); return; }
    let r = null;
    try { r = db && await db.rpc('guardian_link_info', { p_token: token }); } catch (e) { r = null; }
    if (!r || r.error || !r.data) { show('gcFailTitle', 'gcFailBody', { retry: true }); return; }
    if (r.data.state !== 'open') { show('gcClosedTitle', 'gcClosedBody'); return; }
    child = r.data.name;
    words(); view('form');
  }

  async function submit(e) {
    e.preventDefault();
    const btn = $('gcSubmit'); if (ocIsBusy(btn)) return;
    formMsg('');
    let first = null;
    const bad = (id, text) => { err(id, text); if (!first) first = $(id); };
    const name = $('gcName').value.trim().replace(/\s+/g, ' '), rel = $('gcRel').value, phone = phoneOf($('gcPhone').value), year = digits($('gcYear').value);
    if (name.length < 3) bad('gcName', t('gcErrName'));
    if (!rel) bad('gcRel', t('gcErrRel'));
    if (!phone) bad('gcPhone', t('gcErrPhone'));
    if (!/^(19|20)\d\d$/.test(year)) bad('gcYear', t('gcErrYearEmpty'));
    const ticked = BOXES.filter(k => $('gcB_' + k).checked);
    BOXES.forEach(k => { if (k !== OPTIONAL && !ticked.includes(k)) bad('gcB_' + k, t('gcErrBox')); });
    if (first) { first.focus(); formMsg(t('reqFix')); return; }
    ocBusy(btn, true);
    let r;
    try {
      r = await db.rpc('guardian_sign', {
        p_token: token, p_birth_year: Number(year), p_name: name, p_relationship: rel, p_phone: phone,
        p_boxes: ticked.filter(k => k !== OPTIONAL), p_media: ticked.includes(OPTIONAL),
        p_version: OC_LEGAL.guardian, p_lang: ocLang(), p_user_agent: navigator.userAgent.slice(0, 400),
      });
    } catch (x) { r = { error: x }; }
    ocBusy(btn, false);
    if (r.error) { formMsg(ocErrorMessage(r.error)); return; }
    const answer = { wrong_year: ['gcYear', 'gcErrYear'], own_phone: ['gcPhone', 'gcErrOwnPhone'], bad_phone: ['gcPhone', 'gcErrPhone'],
                     bad_name: ['gcName', 'gcErrName'], bad_relationship: ['gcRel', 'gcErrRel'] }[r.data];
    if (r.data === 'ok') show('gcDoneTitle', 'gcDoneBody', { done: true });
    else if (r.data === 'closed') show('gcClosedTitle', 'gcClosedBody');
    else if (answer) { err(answer[0], t(answer[1])); $(answer[0]).focus(); formMsg(t('reqFix')); }
    else formMsg(t('genericError'));
  }

  async function refuse(e) {
    const b = e.target.closest('[data-gcno]'); if (!b || ocIsBusy(b)) return;
    const notMine = b.dataset.gcno === 'not_mine';
    if (!window.confirm(t(notMine ? 'gcNotMyConfirm' : 'gcNoConfirm'))) return;
    ocBusy(b, true);
    const r = await db.rpc('guardian_decline', { p_token: token, p_not_mine: notMine });
    ocBusy(b, false);
    if (r.error) { formMsg(ocErrorMessage(r.error)); return; }
    if (r.data === 'ok') show('gcRefusedTitle', 'gcRefusedBody'); else show('gcClosedTitle', 'gcClosedBody');
  }

  document.addEventListener('DOMContentLoaded', () => {
    build(); words();
    $('gcForm').addEventListener('submit', submit);
    document.querySelector('.gc-no').addEventListener('click', refuse);
    document.querySelectorAll('[data-gclang]').forEach(b => b.addEventListener('click', () => setLanguage(b.dataset.gclang)));
    document.addEventListener('oc:language', words);
    start();
  });
})();
