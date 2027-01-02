/* ============================================
   OBSIDIAN CUP — Organiser page: player list
   The database only returns other players' data to admins
   (see public.is_admin in supabase/migrations/001_foundation.sql).
   ============================================ */
(function () {
  const $ = (s) => document.querySelector(s);
  let db, players = [];

  document.addEventListener('DOMContentLoaded', async () => {
    ocApplyText();
    db = ocClient();
    if (!db) { $('#admMsg').innerHTML = `<p class="acct-msg acct-msg-info">${ocEscape(t('notConfigured'))}</p>`; return; }
    const { data: { session } } = await db.auth.getSession();
    if (!session) {
      $('#admMsg').innerHTML = `<p class="acct-msg acct-msg-info">${ocEscape(t('adminLoginFirst'))} <a href="account.html">${ocEscape(t('btnLogin'))}</a></p>`;
      return;
    }
    const { data: adminEmail } = await db.rpc('is_admin_email');
    if (!adminEmail) { $('#admMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('adminNoAccess'))}</p>`; return; }
    $('#admMsg').innerHTML = '';
    // Admin powers need the two-step code (checked by the database, see 006).
    if (!(await twoStep())) return;
    const { data: isAdmin } = await db.rpc('is_admin');
    if (!isAdmin) { $('#admMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('adminNoAccess'))}</p>`; return; }
    $('#admApp').hidden = false;
    $('#admBackup').addEventListener('click', backup);
    $('#admSearch').addEventListener('input', render);
    $('#admExport').addEventListener('click', exportCsv);
    document.addEventListener('oc:language', () => { render(); showColour(); showLive(); });
    $('#admLiveBtn').addEventListener('click', toggleLive);
    await loadLive();
    $('#admLookClose').addEventListener('click', () => { $('#admLook').hidden = true; });
    showColour();
    setInterval(showColour, 60000);
    await load();
    wireQueues();
    await loadStories();
    await loadQueues();
  });

  // Player stories sent from the Player stories page (028). Organisers read them here
  // and remove them once handled; the database lets only organisers read or remove.
  async function loadStories() {
    const panel = document.querySelector('[data-qpanel="stories"]'); if (!panel) return;
    const r = await db.from('player_stories').select('id, created_at, name, email, tournament, message').order('created_at', { ascending: false }).limit(200);
    if (r.error) { panel.innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('aqStoriesNotReady'))}</p>`; $('#aqStoriesN').textContent = '0'; return; }
    const S = r.data || [];
    $('#aqStoriesN').textContent = S.length;
    panel.innerHTML = S.length ? S.map(x => `
      <article class="adm-qitem adm-qstory" data-story="${ocEscape(x.id)}">
        <div class="adm-qbody">
          <p><strong>${ocEscape(x.name || t('aqStoryAnon'))}</strong> · ${ocEscape(x.tournament)} · ${ocEscape(fmtDate(x.created_at))}</p>
          <p class="adm-story-text">${ocEscape(x.message)}</p>
          <div class="adm-qbtns">${x.email ? `<a class="acct-btn acct-btn-ghost acct-btn-small" href="mailto:${encodeURIComponent(x.email).replace(/%40/g, '@')}?subject=${encodeURIComponent('Your Obsidian Cup story')}">${ocEscape(t('aqStoryReply'))}</a>` : ''}
            <button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-story-remove>${ocEscape(t('aqStoryRemove'))}</button></div>
          <div class="adm-qmsg"></div>
        </div></article>`).join('') : `<p class="acct-muted">${ocEscape(t('aqNone'))}</p>`;
  }
  async function onStoryRemove(e) {
    const b = e.target.closest('[data-story-remove]'); if (!b) return;
    const item = b.closest('[data-story]');
    if (!window.confirm(t('aqStoryRemoveConfirm'))) return;
    b.disabled = true;
    const { error } = await db.from('player_stories').delete().eq('id', item.dataset.story);
    b.disabled = false;
    if (error) { item.querySelector('.adm-qmsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(ocErrorMessage(error))}</p>`; return; }
    await loadStories();
    await loadQueues();
  }

  // Resolves true once this login has passed the second step.
  async function twoStep() {
    const { data: lvl } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (lvl && lvl.currentLevel === 'aal2') return true;
    const { data: f } = await db.auth.mfa.listFactors();
    const all = (f && f.all) || [];
    let factor = ((f && f.totp) || []).find(x => x.status === 'verified');
    $('#admMfa').hidden = false;
    if (factor) {
      $('#mfaTitle').textContent = t('mfaCheckTitle');
      $('#mfaIntro').textContent = t('mfaCheckIntro');
    } else {
      // Remove half-finished set-ups, then start a fresh one.
      for (const x of all.filter(x => x.status !== 'verified')) await db.auth.mfa.unenroll({ factorId: x.id });
      const { data: en, error } = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Obsidian Cup organiser' });
      if (error) { $('#admMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('genericError'))}</p>`; $('#admMfa').hidden = true; return false; }
      factor = { id: en.id };
      $('#mfaTitle').textContent = t('mfaSetupTitle');
      $('#mfaIntro').textContent = t('mfaSetupIntro');
      $('#mfaQr').src = en.totp.qr_code;
      $('#mfaSecret').textContent = en.totp.secret;
      $('#mfaSetup').hidden = false;
    }
    $('#mfaCode').focus();
    return new Promise(resolve => {
      $('#mfaForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = $('#mfaCode').value.replace(/\D/g, '');
        if (code.length !== 6) { $('#mfaMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('mfaWrong'))}</p>`; return; }
        const { error } = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
        if (error) { $('#mfaMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('mfaWrong'))}</p>`; return; }
        $('#admMfa').hidden = true;
        resolve(true);
      });
    });
  }

  // Everything the organiser can read, as one file for the Google Drive.
  // Everything needed to rebuild the database: each table with the column(s) that keep its pages
  // in a fixed order (without an order, rows can repeat or go missing between pages of 1,000).
  // Photos are files, not rows, so they are not in it. A new table must be added here.
  const BACKUP_TABLES = {
    profiles: ['id'], consent_records: ['id'], parent_notices: ['id'], id_submissions: ['player_id'],
    events: ['id'], event_categories: ['id'], teams: ['id'], team_members: ['team_id', 'player_id'],
    team_payments: ['id'], captain_codes: ['code'], player_history: ['id'], player_awards: ['id'],
    player_stories: ['id'], email_queue: ['id'],
    matches: ['id'], match_players: ['match_id', 'side', 'num'], match_notes: ['match_id', 'seq'], match_helpers: ['event_id', 'user_id'],
  };
  async function backup() {
    const btn = $('#admBackup'); if (ocIsBusy(btn)) return;
    ocBusy(btn, true);
    const out = { made_at: new Date().toISOString(), rows: {} }, missing = [];
    try {
      for (const [table, keys] of Object.entries(BACKUP_TABLES)) {
        const rows = [];
        try {
          for (let from = 0; ; from += 1000) {
            let q = db.from(table).select('*');
            for (const k of keys) q = q.order(k);
            const { data, error } = await q.range(from, from + 999);
            if (error) throw error;
            rows.push(...data);
            if (data.length < 1000) break;
          }
          out[table] = rows; out.rows[table] = rows.length;
        } catch (e) { out[table] = 'NOT SAVED'; missing.push(table); }
      }
      const blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `obsidian-cup-backup-${out.made_at.slice(0, 10)}${missing.length ? '-NOT-COMPLETE' : ''}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      $('#admMsg').innerHTML = missing.length
        ? `<p class="acct-msg acct-msg-error">${ocEscape(t('adminBackupPart', { tables: missing.join(', ') }))}</p>`
        : `<p class="acct-msg acct-msg-ok">${ocEscape(t('adminBackupNote'))} ${ocEscape(t('adminBackupCount', { players: out.rows.profiles, teams: out.rows.teams, payments: out.rows.team_payments }))}</p>`;
    } catch (e) {
      $('#admMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('genericError'))}</p>`;
    } finally { ocBusy(btn, false); }
  }

  const initialsOf = p => (p.display_name || p.legal_name || '').trim().split(/\s+/).slice(0, 2).map(w => (w[0] || '').toUpperCase()).join('');

  // Small photos in the list. Each is fetched only when its row comes into
  // view, once, and kept for the rest of the visit (photos are private files,
  // so they are fetched with the organiser's login, not a public link).
  const thumbCache = new Map();          // "<id>:<version>" -> Promise of an object URL (or null)
  const photoOf = (id, v) => {
    const key = id + ':' + v;
    if (!thumbCache.has(key)) thumbCache.set(key, db.storage.from('avatars').download(id + '/avatar.webp')
      .then(({ data }) => data ? URL.createObjectURL(data) : null).catch(() => null));
    return thumbCache.get(key);
  };
  let thumbWatch = null;
  function showThumbs() {
    if (thumbWatch) thumbWatch.disconnect();
    const fill = async el => {
      const url = await photoOf(el.dataset.thumb, el.dataset.v);
      if (!url || !el.isConnected || el.querySelector('img')) return;
      const img = document.createElement('img'); img.alt = ''; img.src = url; el.appendChild(img);
    };
    const els = document.querySelectorAll('[data-thumb]');
    if (!window.IntersectionObserver) { els.forEach(fill); return; }
    thumbWatch = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { thumbWatch.unobserve(e.target); fill(e.target); } }), { rootMargin: '200px' });
    els.forEach(el => thumbWatch.observe(el));
  }

  async function load() {
    const all = [];   // the database hands out 1,000 rows at a time
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from('profiles').select('*').order('created_at', { ascending: false }).order('id').range(from, from + 999);
      if (error) { $('#admMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('genericError'))}</p>`; return; }
      all.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    players = all;
    render();
  }
  // after one decision: only that player again, not the whole list
  async function loadOne(id) {
    const { data, error } = await db.from('profiles').select('*').eq('id', id).maybeSingle();
    const i = players.findIndex(x => x.id === id);
    if (error || !data || i < 0) { await load(); return; }
    players[i] = data;
  }

  function filtered() {
    const q = $('#admSearch').value.trim().toLowerCase();
    if (!q) return players;
    return players.filter(p => [p.player_code, p.legal_name, p.display_name, p.email, p.phone]
      .some(v => (v || '').toLowerCase().includes(q)));
  }

  function render() {
    const list = filtered();
    $('#admCount').textContent = t('adminCount', { n: list.length });
    if (!list.length) { $('#admRows').innerHTML = `<tr><td colspan="10">${ocEscape(t('adminEmpty'))}</td></tr>`; return; }
    const lvl = p => {
      const now = levelOf(p);
      return `<div class="adm-lvl"><strong>${ocEscape(now ? t(LEVEL_KEYS[now]) : t('lvlNotAnswered'))}</strong>` +
        `<select class="acct-select adm-level" data-level="${p.id}" aria-label="${ocEscape(t('lvlOrgLevel'))}">` +
        ['', 'amateur', 'district', 'not_allowed'].map(v =>
          `<option value="${v}" ${(p.playing_level || '') === v ? 'selected' : ''}>${ocEscape(v ? t('lvlOrgPrefix') + ' ' + t(LEVEL_KEYS[v]) : t('lvlOrgNone'))}</option>`).join('') + '</select></div>';
    };
    $('#admRows').innerHTML = list.map(p => `
      <tr>
        <td><code>${ocEscape(p.player_code || '—')}</code></td>
        <td><div class="adm-name"><span class="adm-thumb"${p.avatar_version ? ` data-thumb="${p.id}" data-v="${Number(p.avatar_version)}"` : ''}><span aria-hidden="true">${ocEscape(initialsOf(p))}</span></span><div>${ocEscape(p.legal_name || '—')}${p.display_name ? `<br><span class="acct-hint">${ocEscape(p.display_name)}</span>` : ''}</div></div></td>
        <td>${p.verified_at
          ? `<strong>${ocEscape(t('idVerified'))}</strong><br><span class="acct-hint">${ocEscape(p.id_seen_at ? t('idBySeen') : t('idByPhoto', { type: t(ID_KEYS[p.id_type] || 'idChecked') }))}</span><br><button class="acct-link" type="button" data-verify="${p.id}">${ocEscape(t('idUndo'))}</button>`
          : p.id_seen_at ? `${ocEscape(t('idSeenWaits'))}<br><button class="acct-link" type="button" data-verify="${p.id}">${ocEscape(t('idUndo'))}</button>`
          : queuedIds.has(p.id) ? ocEscape(t('idSentWait'))
          : `${ocEscape(t('idNotChecked'))}<br><button class="acct-link" type="button" data-seen="${p.id}">${ocEscape(t('idSeenBtn'))}</button>`}</td>
        <td>${lvl(p)}</td>
        <td>${ocEscape(p.email || '')}</td>
        <td>${ocAge(p.date_of_birth) ?? '—'}</td>
        <td>${ocEscape(p.gender ? t('gender' + p.gender[0].toUpperCase() + p.gender.slice(1)) : '—')}</td>
        <td>${ocEscape(p.phone || '—')}</td>
        <td>${new Date(p.created_at).toLocaleDateString(ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
        <td><button class="acct-btn acct-btn-ghost acct-btn-small" data-look="${p.id}">${ocEscape(t('adminLookup'))}</button></td>
      </tr>`).join('');
    showThumbs();
    document.querySelectorAll('[data-level]').forEach(sel => sel.addEventListener('change', async () => {
      sel.disabled = true;
      const { error } = await db.rpc('admin_set_level', { p_player: sel.dataset.level, p_level: sel.value });
      sel.disabled = false;
      if (error) { alert(ocErrorMessage(error)); await load(); return; }
      const pl = players.find(x => x.id === sel.dataset.level); if (pl) pl.playing_level = sel.value || null;
    }));
    document.querySelectorAll('[data-seen]').forEach(b => b.addEventListener('click', () => { lookUp(b.dataset.seen); const f = $('#seenForm'); if (f) { f.scrollIntoView({ block: 'center' }); f.querySelector('input').focus({ preventScroll: true }); } }));
    document.querySelectorAll('[data-look]').forEach(b => b.addEventListener('click', () => lookUp(b.dataset.look)));
    document.querySelectorAll('[data-verify]').forEach(b => b.addEventListener('click', async () => {
      if (!window.confirm(t('idUndoConfirm'))) return;
      b.disabled = true;
      const { error } = await db.rpc('admin_set_verified', { p_player: b.dataset.verify, p_verified: false });
      if (error) { alert(ocErrorMessage(error)); b.disabled = false; return; }
      await load();
    }));
  }

  const LEVEL_KEYS = { amateur: 'lvlAmateur', district: 'lvlDistrict', not_allowed: 'lvlNotAllowed' };
  const ID_KEYS = { nid: 'idNid', passport: 'idPassport', student_id: 'idStudent', birth_certificate: 'idBirth' };
  const ID_WHY = ['blurry', 'cut_off', 'differs', 'no_dob', 'wrong_type'];   // the same list as in 040
  const AWARD_KEYS = { mvp: 'awMvp', spiker: 'awSpiker', setter: 'awSetter', receiver: 'awReceiver' };
  // The level shown in the list, worked out like the database does (level_calc
  // in migrations 019 and 027); the database alone decides who may play.
  function levelOf(p) {
    let a = null;
    if (p.lvl_answered_at) {
      const two = new Date(); two.setFullYear(two.getFullYear() - 2);
      const left = p.lvl_left_on ? new Date(p.lvl_left_on + 'T00:00:00') : null;
      // 027 (owner, 2 Dec 2026): only the main national team and service teams are not allowed
      if (p.lvl_national || p.lvl_service || (left && left > two)) a = 'not_allowed';
      else if (p.lvl_district || ['second', 'first', 'premier'].includes(p.lvl_league) || p.lvl_abroad || ['current', 'former'].includes(p.lvl_bksp) || left) a = 'district';
      else a = 'amateur';
    }
    const r = { amateur: 1, district: 2, not_allowed: 3 }, o = p.playing_level;
    if (!a && !o) return null;
    return (r[o] || 0) > (r[a] || 0) ? o : (a || o);
  }

  // ---------- Waiting for you: ID checks, new photos, played before (019) ----------
  let queuedIds = new Set(), seasonsByKey = {};
  const fmtTime = d => new Date(d).toLocaleString(ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' });
  const fmtDate = d => new Date(d).toLocaleDateString(ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  function wireQueues() {
    document.querySelectorAll('[data-qtab]').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('[data-qtab]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
      document.querySelectorAll('[data-qpanel]').forEach(pn => { pn.hidden = pn.dataset.qpanel !== b.dataset.qtab; });
    }));
    $('#admQueue').addEventListener('click', onQueueClick);
    $('#admQueue').addEventListener('click', onStoryRemove);
  }
  const docCache = new Map();
  // v changes when the player sends another photo under the same name: without it the old photo would stay on screen
  const docOf = (bucket, path, v) => {
    const key = bucket + '/' + path + '#' + v;
    if (!docCache.has(key)) docCache.set(key, db.storage.from(bucket).download(path).then(({ data }) => data ? URL.createObjectURL(data) : null).catch(() => null));
    return docCache.get(key);
  };
  let imgWatch = null;
  function fillImgs(root) {   // each photo is fetched when it comes near the screen
    if (imgWatch) imgWatch.disconnect();
    const fill = async el => {
      const [bucket, path, v] = el.dataset.img.split('|');
      const url = await docOf(bucket, path, v);
      if (!el.isConnected) return;
      el.innerHTML = url ? `<a href="${url}" target="_blank" rel="noopener"><img alt="" src="${url}" /></a>` : `<span class="acct-hint">${ocEscape(t('aqPhotoNoLoad'))}</span>`;
    };
    const els = root.querySelectorAll('[data-img]');
    if (!window.IntersectionObserver) { els.forEach(fill); return; }
    imgWatch = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { imgWatch.unobserve(e.target); fill(e.target); } }), { rootMargin: '800px' });
    els.forEach(el => imgWatch.observe(el));
  }
  async function loadQueues() {
    const [ids, photos, claims, seasons] = await Promise.all([
      db.rpc('admin_id_queue'), db.rpc('admin_photo_queue'), db.rpc('admin_claim_queue'),
      db.from('history_seasons').select('*')]);
    if (ids.error || photos.error || claims.error) { $('#aqMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('aqNotReady'))}</p>`; return; }
    (seasons.data || []).forEach(x => { seasonsByKey[x.key] = x; });
    const I = ids.data || [], P = photos.data || [], C = claims.data || [];
    queuedIds = new Set(I.map(x => x.player_id));
    $('#aqIdsN').textContent = I.length; $('#aqPhotosN').textContent = P.length; $('#aqClaimsN').textContent = C.length;
    const n = I.length + P.length + C.length + (Number(($('#aqPaymentsN') || {}).textContent) || 0) + (Number(($('#aqStoriesN') || {}).textContent) || 0);
    $('#aqCount').textContent = n ? t('aqWaitingN', { n }) : t('aqNone');
    $('#aqCount').className = 'acct-badge ' + (n ? 'is-wait' : 'is-ok');
    const none = `<p class="acct-muted">${ocEscape(t('aqNone'))}</p>`;
    // corrections typed in other cards survive when the list is drawn again (same photo only)
    const typed = {};
    document.querySelectorAll('.adm-qitem[data-kind="id"]').forEach(el => el.querySelectorAll('[data-f]').forEach(i => {
      const was = i.tagName === 'SELECT' ? ([...i.options].find(o => o.defaultSelected) || i.options[0]).value : i.defaultValue;
      if (i.value !== was) typed[el.dataset.qid + '|' + el.dataset.v + '|' + i.dataset.f] = i.value;
    }));
    const panel = k => document.querySelector(`[data-qpanel="${k}"]`);
    panel('ids').innerHTML = I.length ? I.map(x => `
      <article class="adm-qitem" data-qid="${x.player_id}" data-kind="id" data-photos="${x.photo_count}" data-v="${ocEscape(x.submitted_at || '')}">
        <div class="adm-qphotos">
          <figure><div class="adm-qimg" data-img="avatars|${x.player_id}/avatar.webp|${Number(x.avatar_version) || 0}"></div><figcaption>${ocEscape(t('aqProfilePhoto'))}</figcaption></figure>
          <figure><div class="adm-qimg" data-img="id-docs|${x.player_id}/id-1.webp|${ocEscape(x.submitted_at || '')}"></div><figcaption>${ocEscape(t(ID_KEYS[x.id_type]))}</figcaption></figure>
          ${x.photo_count > 1 ? `<figure><div class="adm-qimg" data-img="id-docs|${x.player_id}/id-2.webp|${ocEscape(x.submitted_at || '')}"></div><figcaption>${ocEscape(t('aqSchoolId'))}</figcaption></figure>` : ''}
        </div>
        <div class="adm-qbody">
          <p><code>${ocEscape(x.player_code || '—')}</code> · ${ocEscape(t('aqSentOn', { date: fmtDate(x.submitted_at) }))}</p>
          ${sameAs(x)}
          ${x.id_type === 'birth_certificate' ? `<p><a href="https://everify.bdris.gov.bd/" target="_blank" rel="noopener">${ocEscape(t('aqEverify'))}</a><br><span class="acct-hint">${ocEscape(t('aqEverifyHint'))}</span></p>` : ''}
          <div class="acct-row">
            <div class="acct-field"><label for="qn-${x.player_id}">${ocEscape(t('aqLegalName'))}</label><input class="acct-input" id="qn-${x.player_id}" data-f="name" value="${ocEscape(x.legal_name || '')}" maxlength="120" /></div>
            <div class="acct-field"><label for="qd-${x.player_id}">${ocEscape(t('dob'))}</label><input class="acct-input" id="qd-${x.player_id}" type="date" data-f="dob" value="${ocEscape(x.date_of_birth || '')}" /></div>
            <div class="acct-field"><label for="qg-${x.player_id}">${ocEscape(t('gender'))}</label><select class="acct-select" id="qg-${x.player_id}" data-f="gender">
              <option value="">${ocEscape(t('choose'))}</option>
              <option value="female"${x.gender === 'female' ? ' selected' : ''}>${ocEscape(t('genderFemale'))}</option>
              <option value="male"${x.gender === 'male' ? ' selected' : ''}>${ocEscape(t('genderMale'))}</option></select></div>
          </div>
          <p class="acct-hint">${ocEscape(t('aqAsOnId'))}</p>
          <div data-parent="${x.player_id}"></div>
          <div class="acct-field"><label for="why-${x.player_id}">${ocEscape(t('aqWhy'))}</label><select class="acct-select" id="why-${x.player_id}" data-why><option value="">${ocEscape(t('choose'))}</option>${ID_WHY.map(k => `<option value="${k}">${ocEscape(t('idWhy_' + k))}</option>`).join('')}</select></div>
          <div class="adm-qbtns"><button class="acct-btn acct-btn-small" type="button" data-q="approve">${ocEscape(t('aqApprove'))}</button>
            <button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-q="reject">${ocEscape(t('aqReject'))}</button></div>
          <div class="adm-qmsg"></div>
        </div>
      </article>`).join('') : none;
    panel('photos').innerHTML = P.length ? P.map(x => `
      <article class="adm-qitem" data-qid="${x.player_id}" data-kind="photo" data-v="${Number(x.avatar_version) || 0}">
        <div class="adm-qphotos"><figure><div class="adm-qimg" data-img="avatars|${x.player_id}/avatar.webp|${Number(x.avatar_version) || 0}"></div><figcaption>${ocEscape(t('aqNewPhoto'))}</figcaption></figure></div>
        <div class="adm-qbody"><p><strong>${ocEscape(x.legal_name || '—')}</strong> · <code>${ocEscape(x.player_code || '')}</code></p>
          <p class="acct-hint">${ocEscape(t('aqPhotoHint'))}</p>${(players.find(y => y.id === x.player_id) || {}).verified_at ? `<p class="acct-msg acct-msg-info">${ocEscape(t('aqPhotoSwap'))}</p>` : ''}
          <div class="adm-qbtns"><button class="acct-btn acct-btn-small" type="button" data-q="approve">${ocEscape(t('aqApprove'))}</button>
            <button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-q="reject">${ocEscape(t('aqAskNew'))}</button></div>
          <div class="adm-qmsg"></div></div>
      </article>`).join('') : none;
    panel('claims').innerHTML = C.length ? C.map(x => {
      const se = seasonsByKey[x.season_key];
      const title = se ? t('hiSeasonName', { sport: t(se.sport === 'futsal' ? 'sport_football' : 'sport_volleyball'), n: se.number }) : x.season_key;
      const same = x.winner_name && x.legal_name && x.winner_name.trim().toLowerCase() === x.legal_name.trim().toLowerCase();
      return `<article class="adm-qitem adm-qclaim" data-qid="${x.id}" data-kind="${x.kind}">
        <div class="adm-qbody">
          <p><strong>${ocEscape(x.legal_name || '—')}</strong> · <code>${ocEscape(x.player_code || '')}</code></p>
          <p>${ocEscape(title)} · ${ocEscape(x.category)} · ${ocEscape(x.team_name || '—')}${x.kind === 'season' && !x.team_listed ? ` <span class="acct-tag">${ocEscape(t('aqNotListed'))}</span>` : ''}</p>
          ${x.kind === 'award' ? `<p><strong>${ocEscape(t(AWARD_KEYS[x.award]))}</strong> · ${ocEscape(t('aqSiteSays', { name: x.winner_name || '—' }))} ${same ? '' : `<span class="acct-tag">${ocEscape(t('aqNameDiffers'))}</span>`}</p>` : ''}
          <div class="adm-qbtns"><button class="acct-btn acct-btn-small" type="button" data-q="approve">${ocEscape(t('aqApprove'))}</button>
            <button class="acct-btn acct-btn-ghost acct-btn-small" type="button" data-q="reject">${ocEscape(t('aqReject'))}</button></div>
          <div class="adm-qmsg"></div>
        </div></article>`;
    }).join('') : none;
    fillImgs($('#admQueue'));
    document.querySelectorAll('.adm-qitem[data-kind="id"]').forEach(el => el.querySelectorAll('[data-f]').forEach(i => {
      const v = typed[el.dataset.qid + '|' + el.dataset.v + '|' + i.dataset.f]; if (v != null) i.value = v;
    }));
    I.filter(x => !(ocAge(x.date_of_birth) >= 18)).forEach(x => parentBox(document.querySelector(`[data-parent="${x.player_id}"]`), x.player_id));
    render();
  }
  // One person, two accounts: another account with the same name and date of birth.
  function sameAs(x) {
    const key = p => (p.legal_name || '').toLowerCase().replace(/\s+/g, ' ').trim() + '|' + p.date_of_birth;
    const twins = players.filter(p => p.id !== x.player_id && p.date_of_birth && key(p) === key(x)).map(p => p.player_code);
    return twins.length ? `<p class="acct-msg acct-msg-error">${ocEscape(t('aqSame', { codes: twins.join(', ') }))}</p>` : '';
  }
  // Under 18 (032): the parent's email, when the player ticked and when our email went out, and one
  // button if the parent writes back. Nothing shows for adults or before 032 is run.
  async function parentBox(box, id) {
    if (!box) return;
    const { data, error } = await db.from('parent_notices').select('*').eq('player_id', id).order('id', { ascending: false }).limit(1).maybeSingle();
    if (error || !data || !data.parent_email) return;
    const no = data.refused_at;
    box.className = 'adm-parent';
    box.innerHTML = `<p><strong>${ocEscape(t('paEmail'))}</strong><br><a href="mailto:${ocEscape(data.parent_email)}">${ocEscape(data.parent_email)}</a></p>
      <p class="acct-hint">${ocEscape(t('paAdmTicked', { date: fmtTime(data.ticked_at) }))}<br>${ocEscape(data.emailed_at ? t('paAdmSent', { date: fmtTime(data.emailed_at) }) : t('paAdmNotSent'))}</p>
      ${no ? `<p class="acct-msg acct-msg-error">${ocEscape(t('paAdmRefused', { date: fmtTime(no) }))}</p>` : ''}
      <button class="acct-link" type="button" data-pa>${ocEscape(t(no ? 'paAdmYes' : 'paAdmNo'))}</button><div data-pa-msg></div>`;
    box.querySelector('[data-pa]').addEventListener('click', async (e) => {
      const b = e.currentTarget; if (ocIsBusy(b)) return;
      if (!no && !window.confirm(t('paAdmNoAsk'))) return;
      ocBusy(b, true);
      const r = await db.rpc('admin_parent_answer', { p_player: id, p_agrees: !!no });
      ocBusy(b, false);
      if (r.error) { box.querySelector('[data-pa-msg]').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(ocErrorMessage(r.error))}</p>`; return; }
      const kept = !no && !(await removeIdPhotos([id + '/id-1.webp', id + '/id-2.webp']));
      await load(); await loadQueues(); lookUp(id);
      if (kept) idPhotoLeft([id + '/id-1.webp', id + '/id-2.webp']);
    });
  }
  // The page can be open for hours: has the player sent another photo since this one was drawn?
  async function sameAsShown(item, kind, id) {
    const r = kind === 'id' ? await db.from('id_submissions').select('submitted_at').eq('player_id', id).maybeSingle()
      : await db.from('profiles').select('avatar_version').eq('id', id).maybeSingle();
    if (r.error) return true;   // the database still checks the decision itself
    const now = r.data ? (kind === 'id' ? r.data.submitted_at : r.data.avatar_version) : '';
    return kind === 'id' ? Date.parse(now) === Date.parse(item.dataset.v) : String(Number(now) || 0) === item.dataset.v;
  }
  async function onQueueClick(e) {
    const b = e.target.closest('[data-q]'); if (!b) return;
    const item = b.closest('.adm-qitem'), kind = item.dataset.kind, id = item.dataset.qid, ok = b.dataset.q === 'approve';
    const say = (text, k) => { item.querySelector('.adm-qmsg').innerHTML = `<p class="acct-msg acct-msg-${k || 'error'}">${ocEscape(text)}</p>`; };
    const why = kind === 'id' && !ok ? item.querySelector('[data-why]') : null;
    if (why && !why.value) { say(t('aqWhyFirst')); why.focus(); return; }
    if (!ok && !window.confirm(t(kind === 'photo' ? 'aqAskNewConfirm' : 'aqRejectConfirm'))) return;
    b.disabled = true;
    if ((kind === 'id' || kind === 'photo') && !(await sameAsShown(item, kind, id))) {
      await loadOne(id); await loadQueues();
      $('#aqMsg').innerHTML = `<p class="acct-msg acct-msg-info" role="status">${ocEscape(t('aqNewerPhoto'))}</p>`;
      $('#aqMsg').scrollIntoView({ block: 'nearest' });
      return;
    }
    let res, left = null;
    if (kind === 'id') {
      const files = [id + '/id-1.webp'].concat(item.dataset.photos === '2' ? [id + '/id-2.webp'] : []);
      if (ok) {
        const f = k => item.querySelector(`[data-f="${k}"]`).value;
        res = await db.rpc('admin_check_id', { p_player: id, p_legal_name: f('name').trim(), p_dob: f('dob') || null, p_gender: f('gender') });
      } else {
        res = await db.rpc('admin_reject_id', { p_player: id, p_why: why.value });
        if (res.error && res.error.code === 'PGRST202') res = await db.rpc('admin_reject_id', { p_player: id });   // 040 not run yet
      }
      if (!res.error && !(await removeIdPhotos(files))) left = files;   // the ID photo is deleted either way
    } else if (kind === 'photo') {
      res = ok ? await db.rpc('admin_approve_photo', { p_player: id, p_ok: true }) : await askNewPhoto(id);
    } else {
      res = await db.rpc('admin_decide_claim', { p_kind: kind, p_id: id, p_approve: ok, p_note: null });
    }
    b.disabled = false;
    if (res.error) { say(ocErrorMessage(res.error)); return; }
    // the last player of a paid team may just have become ready: confirm now, not at the hourly check
    if (ok && (kind === 'id' || kind === 'photo')) await db.rpc('confirm_ready_teams');
    if (kind === 'id' || kind === 'photo') await loadOne(id);
    await loadQueues();
    $('#aqMsg').innerHTML = `<p class="acct-msg acct-msg-ok">${ocEscape(t(ok ? 'aqApproved' : kind === 'photo' ? 'aqAskedNew' : 'aqRejected'))}</p>`;
    if (left) idPhotoLeft(left);
  }
  // The site promises that ID photos are deleted after the check. The check itself is one request and
  // the photo another, so a lost connection in between must be seen, not passed over in silence.
  async function removeIdPhotos(files) {
    for (let i = 0; i < 3; i++) {
      const r = await db.storage.from('id-docs').remove(files).catch(e => ({ error: e }));
      if (!r || !r.error) return true;
      if (i < 2) await new Promise(res => setTimeout(res, 800));
    }
    return false;
  }
  function idPhotoLeft(files) {
    const m = $('#aqMsg');
    m.innerHTML = `<div class="acct-msg acct-msg-error"><p>${ocEscape(t('aqIdLeft'))}</p><button class="acct-btn acct-btn-ghost acct-btn-small" type="button">${ocEscape(t('aqIdLeftTry'))}</button></div>`;
    m.querySelector('button').addEventListener('click', async (e) => {
      const b = e.currentTarget; if (ocIsBusy(b)) return;
      ocBusy(b, true);
      const ok = await removeIdPhotos(files);
      ocBusy(b, false);
      if (ok) m.innerHTML = `<p class="acct-msg acct-msg-ok">${ocEscape(t('aqIdLeftDone'))}</p>`;
    });
  }
  // Remove a player's photo and ask for a new one (030). The account tells the player.
  async function askNewPhoto(id) {
    const res = await db.rpc('admin_ask_new_photo', { p_player: id });
    if (!res.error) await db.storage.from('avatars').remove([id + '/avatar.webp']);
    return res;
  }

  // Live-card switch: on for event days, off the rest of the time.
  let liveOn = false;
  async function loadLive() {
    const { data } = await db.from('site_settings').select('on_off').eq('key', 'live_card').maybeSingle();
    liveOn = !!(data && data.on_off);
    showLive();
  }
  function showLive() {
    $('#admLiveState').textContent = t(liveOn ? 'adminLiveOn' : 'adminLiveOff');
    $('#admLiveState').className = 'acct-badge ' + (liveOn ? 'is-ok' : 'is-wait');
    $('#admLiveWhat').textContent = t(liveOn ? 'adminLiveOnWhat' : 'adminLiveOffWhat');
    $('#admLiveBtn').textContent = t(liveOn ? 'adminLiveTurnOff' : 'adminLiveTurnOn');
    $('#admLiveBtn').setAttribute('aria-pressed', String(liveOn));
    $('#admLiveBtn').className = 'acct-btn acct-btn-small' + (liveOn ? ' acct-btn-ghost' : '');
    $('#admColour').hidden = !liveOn;
  }
  async function toggleLive() {
    const btn = $('#admLiveBtn');
    btn.disabled = true;
    const { error } = await db.rpc('admin_set_switch', { p_key: 'live_card', p_on: !liveOn });
    btn.disabled = false;
    if (error) { $('#admLiveMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(ocErrorMessage(error))}</p>`; return; }
    $('#admLiveMsg').innerHTML = '';
    liveOn = !liveOn;
    showLive();
  }

  function showColour() {
    const c = ocCardColour();
    $('#admSwatch').style.background = c.hex;
    $('#admColourText').textContent = t('adminTodayColour', { colour: c.name });
  }

  // Quick check of one player: photo, name on ID, date of birth, age, ID status, team.
  function lookAnswers(p) {
    const old = p.old_level ? ` <span class="acct-hint">${ocEscape(t('adminOldLevel', { level: p.old_level }))}</span>` : '';
    if (!p.lvl_answered_at) return `<p class="acct-muted">${ocEscape(t('lvlNotAnswered'))}${old}</p>`;
    const yn = v => t(v ? 'lvYes' : 'lvNo');
    const league = { none: 'lvNo', second: 'lvLeagueSecond', first: 'lvLeagueFirst', premier: 'lvLeaguePremier' };
    const bksp = { never: 'lvNo', current: 'lvBkspCurrent', former: 'lvBkspFormer' };
    const rows = [['lvQNational', yn(p.lvl_national)], ['lvQLeague', t(league[p.lvl_league] || 'lvNo')], ['lvQService', yn(p.lvl_service)],
      ['lvQDistrict', yn(p.lvl_district)], ['lvQBksp', t(bksp[p.lvl_bksp] || 'lvNo')], ['lvQAbroad', yn(p.lvl_abroad)],
      ['lvLeftOn', p.lvl_left_on ? fmtDate(p.lvl_left_on) : '—']];
    const now = levelOf(p);
    return `<p><strong>${ocEscape(now ? t(LEVEL_KEYS[now]) : '—')}</strong>${old}</p>
      <dl class="adm-answers">${rows.map(([k, v]) => `<div><dt>${ocEscape(t(k))}</dt><dd>${ocEscape(v)}</dd></div>`).join('')}</dl>
      <button class="acct-link" type="button" id="lvlUnlock">${ocEscape(t('lvlUnlock'))}</button>`;
  }

  // A known player whose real ID an organiser has seen before: verified without a photo of it (038).
  function seenForm(p) {
    const g = v => `<option value="${v}"${p.gender === v ? ' selected' : ''}>${ocEscape(t(v === 'female' ? 'genderFemale' : 'genderMale'))}</option>`;
    return `<form class="adm-lookblock" id="seenForm" novalidate><p class="acct-pc-sub">${ocEscape(t('idSeenTitle'))}</p><p class="acct-hint">${ocEscape(t('idSeenHint'))}</p>
      <div class="acct-row">
        <div class="acct-field"><label for="seenName">${ocEscape(t('aqLegalName'))}</label><input class="acct-input" id="seenName" maxlength="120" value="${ocEscape(p.legal_name || '')}" /></div>
        <div class="acct-field"><label for="seenDob">${ocEscape(t('dob'))}</label><input class="acct-input" type="date" id="seenDob" value="${ocEscape(p.date_of_birth || '')}" /></div></div>
      <div class="acct-row">
        <div class="acct-field"><label for="seenGender">${ocEscape(t('gender'))}</label><select class="acct-select" id="seenGender"><option value="">${ocEscape(t('choose'))}</option>${g('female')}${g('male')}</select></div>
        <div class="acct-field"><label for="seenType">${ocEscape(t('idSeenType'))}</label><select class="acct-select" id="seenType"><option value="">${ocEscape(t('idSeenNoType'))}</option>${Object.keys(ID_KEYS).map(k => `<option value="${k}">${ocEscape(t(ID_KEYS[k]))}</option>`).join('')}</select></div></div>
      ${sameAs({ player_id: p.id, legal_name: p.legal_name, date_of_birth: p.date_of_birth })}
      <div id="seenMsg" role="alert"></div>
      <button class="acct-btn acct-btn-small" type="submit" id="seenSave">${ocEscape(t('idSeenSave'))}</button></form>`;
  }
  async function saveSeen(id) {
    const b = $('#seenSave'); if (ocIsBusy(b)) return;
    ocBusy(b, true);
    const r = await db.rpc('admin_id_seen', { p_player: id, p_legal_name: $('#seenName').value.trim(), p_dob: $('#seenDob').value || null, p_gender: $('#seenGender').value, p_type: $('#seenType').value || null });
    ocBusy(b, false);
    if (r.error) {
      $('#seenMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(r.error.code === 'PGRST202' ? t('idSeenNotYet') : ocErrorMessage(r.error))}</p>`; return;
    }
    if (r.data === 'verified') await db.rpc('confirm_ready_teams');   // like a checked ID: a paid team may just have become ready
    await load(); await loadQueues(); lookUp(id);
    $('#admLookBody').insertAdjacentHTML('afterbegin', `<p class="acct-msg acct-msg-ok" role="status">${ocEscape(t(r.data === 'parent' ? 'idSeenParentOk' : 'idSeenOk'))}</p>`);
  }

  const tel = n => n ? `<a href="tel:${ocEscape(String(n).replace(/[^+\d]/g, ''))}">${ocEscape(n)}</a>` : '';
  // for the team lists in js/admin-events.js
  window.ocAdmin = { player: id => players.find(x => x.id === id), photo: (id, v) => photoOf(id, v), look: id => lookUp(id) };
  async function lookUp(id) {
    const p = players.find(x => x.id === id);
    if (!p) return;
    const box = $('#admLookBody');
    const age = ocAge(p.date_of_birth);
    const dob = p.date_of_birth ? new Date(p.date_of_birth + 'T00:00:00').toLocaleDateString(ocLang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
    const initials = initialsOf(p);
    box.innerHTML = `
      <div class="acct-pc-id">
        <div class="acct-pc-photo adm-look-photo"><span>${ocEscape(initials)}</span><img id="admLookImg" alt="" hidden /></div>
        <div class="acct-pc-who">
          <p class="acct-pc-name">${ocEscape(p.display_name || p.legal_name || '—')}</p>
          <p class="acct-muted">${ocEscape(t('checkLegalName', { name: p.legal_name || '—' }))}</p>
          <p class="acct-pc-code">${ocEscape(p.player_code || '')}</p>
        </div>
      </div>
      <dl class="acct-pc-facts">
        <div><dt>${ocEscape(t('cardDob'))}</dt><dd>${ocEscape(dob)}${age != null ? ' · ' + ocEscape(t('checkAge', { n: age })) : ''}</dd></div>
        <div><dt>${ocEscape(t('colStatus'))}</dt><dd><span class="acct-badge ${p.verified_at ? 'is-ok' : 'is-wait'}">${ocEscape(t(p.verified_at ? 'cardIdOk' : 'cardIdNo'))}</span></dd></div>
        ${age != null && age < 18 ? `<div><dt>${ocEscape(t('laterGuardian'))}</dt><dd><span class="acct-badge ${p.guardian_consent_at ? 'is-ok' : 'is-wait'}">${ocEscape(t(p.guardian_consent_at ? 'checkGuardianOk' : 'checkGuardianNo'))}</span></dd></div>` : ''}
      </dl>
      <div class="adm-lookblock"><p class="acct-pc-sub">${ocEscape(t('secEmergency'))}</p>
        <p>${p.emergency_phone || p.emergency_name ? `${ocEscape([p.emergency_name, p.emergency_relationship].filter(Boolean).join(', '))} ${tel(p.emergency_phone)}` : ocEscape(t('lkNoEmergency'))}</p>
        <p class="acct-hint">${ocEscape(t('colPhone'))}: ${p.phone ? tel(p.phone) : '—'}</p></div>
      <div id="admLookParent"></div>
      ${p.verified_at || p.id_seen_at || queuedIds.has(p.id) ? '' : seenForm(p)}
      <div class="acct-pc-now"><p class="acct-pc-sub">${ocEscape(t('cardNow'))}</p><div id="admLookTeams"><p class="acct-muted">${ocEscape(t('loading'))}</p></div></div>
      <div class="acct-pc-now"><p class="acct-pc-sub">${ocEscape(t('lkPast'))}</p><div id="admLookPast"><p class="acct-muted">${ocEscape(t('loading'))}</p></div></div>
      <div class="adm-lookblock"><p class="acct-pc-sub">${ocEscape(t('lvlAnswers'))}</p>${lookAnswers(p)}</div>
      <div class="adm-lookblock"><p class="acct-pc-sub">${ocEscape(t('banTitle'))}</p>
        ${p.banned_until ? `<p class="acct-msg acct-msg-error">${ocEscape(t('banActive', { date: fmtDate(p.banned_until), reason: p.banned_reason || '' }))}</p>` : ''}
        <div class="acct-row"><div class="acct-field"><label for="banUntil">${ocEscape(t('banUntil'))}</label><input class="acct-input" type="date" id="banUntil" value="${ocEscape(p.banned_until || '')}" /></div>
          <div class="acct-field"><label for="banReason">${ocEscape(t('banReason'))}</label><input class="acct-input" id="banReason" maxlength="300" value="${ocEscape(p.banned_reason || '')}" /></div></div>
        <div class="adm-qbtns"><button class="acct-btn acct-btn-small" type="button" id="banSave">${ocEscape(t('banSave'))}</button>${p.banned_until ? `<button class="acct-btn acct-btn-ghost acct-btn-small" type="button" id="banClear">${ocEscape(t('banClear'))}</button>` : ''}</div>
        <div id="banMsg"></div></div>`;
    $('#admLook').hidden = false;
    $('#admLook').scrollIntoView({ block: 'start', behavior: 'auto' });
    parentBox($('#admLookParent'), id);
    if ($('#seenForm')) $('#seenForm').addEventListener('submit', e => { e.preventDefault(); saveSeen(id); });
    const unlock = $('#lvlUnlock');
    if (unlock) unlock.addEventListener('click', async () => {
      if (!window.confirm(t('lvlUnlockConfirm'))) return;
      const { error } = await db.rpc('admin_unlock_level_answers', { p_player: id });
      if (error) { alert(ocErrorMessage(error)); return; }
      await load(); lookUp(id);
    });
    const ban = async (until) => {
      const reason = $('#banReason').value.trim();
      if (until && !reason) { $('#banMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(t('banNeedReason'))}</p>`; return; }
      const { error } = await db.rpc('admin_ban', { p_player: id, p_until: until || null, p_reason: reason || null });
      if (error) { $('#banMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(ocErrorMessage(error))}</p>`; return; }
      await load(); lookUp(id);
    };
    $('#banSave').addEventListener('click', () => ban($('#banUntil').value));
    if ($('#banClear')) $('#banClear').addEventListener('click', () => ban(null));
    const [hs, as] = await Promise.all([db.from('player_history').select('*').eq('player_id', id), db.from('player_awards').select('*').eq('player_id', id)]);
    const seName = k => { const se = seasonsByKey[k]; return se ? t('hiSeasonName', { sport: t(se.sport === 'futsal' ? 'sport_football' : 'sport_volleyball'), n: se.number }) : k; };
    const stTag = st => st === 'approved' ? '' : ` <span class="acct-tag">${ocEscape(t(st === 'rejected' ? 'lkRejected' : 'lkWaiting'))}</span>`;
    const past = [].concat((hs.data || []).map(h => ({ k: h.season_key, html: `<li><strong>${ocEscape(seName(h.season_key))}</strong><span>${ocEscape(h.category)} · ${ocEscape(h.team_name || '—')}${stTag(h.status)}</span></li>` })),
      (as.data || []).map(a => ({ k: a.season_key, html: `<li><strong>${ocEscape(AWARD_KEYS[a.award] ? t(AWARD_KEYS[a.award]) : a.award)}</strong><span>${ocEscape(seName(a.season_key))} · ${ocEscape(a.category)}${stTag(a.status)}</span></li>` })))
      .sort((x, y) => String(y.k).localeCompare(String(x.k)));
    $('#admLookPast').innerHTML = (hs.error || as.error) ? `<p class="acct-msg acct-msg-error">${ocEscape(ocErrorMessage(hs.error || as.error))}</p>`
      : past.length ? '<ul class="acct-pc-teams">' + past.map(x => x.html).join('') + '</ul>' : `<p class="acct-muted">${ocEscape(t('lkNoPast'))}</p>`;
    const { data: teams } = await db.rpc('admin_player_teams', { p_player: id });
    const list = teams || [];
    $('#admLookTeams').innerHTML = list.length
      ? '<ul class="acct-pc-teams">' + list.map(x => `<li><strong>${ocEscape(x.team)}</strong><span>${ocEscape(x.event)} · ${ocEscape(x.category)}${x.jersey != null ? ' · #' + ocEscape(String(x.jersey)) : ''}</span>${x.status === 'approved' ? '' : `<span class="acct-tag">${ocEscape(t('cardWaiting'))}</span>`}</li>`).join('') + '</ul>'
      : `<p class="acct-muted">${ocEscape(t('checkNoTeam'))}</p>`;
    if (p.avatar_version) {
      box.querySelector('.acct-pc-facts').insertAdjacentHTML('afterend', `<div class="adm-lookblock"><p class="acct-pc-sub">${ocEscape(t('aqProfilePhoto'))}</p><div class="adm-qbtns"><button class="acct-btn acct-btn-ghost acct-btn-small" type="button" id="lookAskPhoto">${ocEscape(t('aqAskNew'))}</button></div><div id="lookPhotoMsg"></div></div>`);
      $('#lookAskPhoto').addEventListener('click', async () => {
        if (!window.confirm(t('aqAskNewConfirm'))) return;
        const { error } = await askNewPhoto(id);
        if (error) { $('#lookPhotoMsg').innerHTML = `<p class="acct-msg acct-msg-error">${ocEscape(ocErrorMessage(error))}</p>`; return; }
        await load(); await loadQueues(); lookUp(id);
        $('#admLookBody').insertAdjacentHTML('afterbegin', `<p class="acct-msg acct-msg-ok" role="status">${ocEscape(t('aqAskedNew'))}</p>`);
      });
      const url = await photoOf(p.id, Number(p.avatar_version));
      const img = $('#admLookImg');
      if (url && img) { img.src = url; img.hidden = false; }
      else if (img) img.closest('.adm-look-photo').insertAdjacentHTML('afterend', `<p class="acct-msg acct-msg-error" role="status">${ocEscape(t('adminPhotoFail'))}</p>`);
    }
  }

  function exportCsv() {
    const cols = ['player_code', 'legal_name', 'display_name', 'email', 'date_of_birth', 'gender', 'phone', 'school', 'college', 'clubs', 'school_club', 'instagram',
                  'emergency_name', 'emergency_relationship', 'emergency_phone', 'language', 'media_feature', 'sports', 'level', 'playing_level', 'lvl_national', 'lvl_league', 'lvl_service', 'lvl_abroad', 'lvl_district', 'lvl_bksp', 'lvl_left_on', 'id_type', 'id_last4', 'verified_at', 'banned_until', 'created_at'];
    const cell = v => {
      let s = v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
      if (/^[\s]*[=+\-@|]|^[\t\r\n]/.test(s)) s = "'" + s;   // stop spreadsheet formula injection (also behind spaces or a tab)
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const lines = [cols.join(',')].concat(filtered().map(p => cols.map(c => cell(c === 'level' ? levelOf(p) : p[c])).join(',')));
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `obsidian-cup-players-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
})();
