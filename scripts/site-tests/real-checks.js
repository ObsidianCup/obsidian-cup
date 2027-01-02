// The whole registration, with nothing pretended except the internet address: the real pages, the real supabase-js and the
// real database rules (every migration, in an in-memory Postgres). The other tests use a stand-in that always agrees.
// A new player becomes a captain, sends a photo and an ID; the organiser opens a tournament and checks them; players join
// with the link; the fee is paid and confirmed; the list is printed.
// Run: PGLITE=/folder/with/pglite node scripts/site-tests/real-checks.js /tmp/oc-shots [en|bn]   (site on localhost:8765)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const { createRequire } = require('module');
const OUT = process.argv[2] || '/tmp/oc-shots', LANG = process.argv[3] || 'en', ROOT = path.join(__dirname, '../..'), U = 'http://localhost:8765';
const { PGlite } = createRequire(path.join(process.env.PGLITE || process.cwd(), 'x.js'))('@electric-sql/pglite');
let bad = 0; const say = (ok, m, x) => { console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : JSON.stringify(x ?? '')); if (!ok) bad++; };
const day = n => new Date(Date.now() + n * 864e5 + 6 * 36e5).toISOString().slice(0, 10);

// ---------- a small copy of Supabase's web address, answered by the real rules ----------
async function makeServer(db) {
  const all = async (q, a) => (await db.query(q, a)).rows;
  const fks = await all(`select c.conrelid::regclass::text t, a.attname c, c.confrelid::regclass::text f from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] where contype = 'f' and connamespace = 'public'::regnamespace`);
  const cols = {}; for (const r of await all(`select table_name t, column_name c, format_type(a.atttypid, a.atttypmod) y from information_schema.columns i join pg_attribute a on a.attrelid = ('public.' || quote_ident(i.table_name))::regclass and a.attname = i.column_name where table_schema = 'public'`)) (cols[r.t] ||= {})[r.c] = r.y;
  const procs = {}; for (const r of await all(`select p.proname n, p.proretset s, t.typtype k, t.typname y, (p.proargmodes is not null) o, coalesce((select json_agg(json_build_object('n', coalesce(p.proargnames[i], ''), 't', format_type(p.proargtypes[i - 1], null)) order by i) from generate_series(1, p.pronargs) i), '[]') a from pg_proc p join pg_type t on t.oid = p.prorettype where pronamespace = 'public'::regnamespace`)) (procs[r.n] ||= []).push(r);
  const objects = new Map(), refused = []; let line = Promise.resolve();
  const as = (who, aal, job) => line = line.then(async () => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [who || '', who ? JSON.stringify({ sub: who, aal, role: 'authenticated' }) : '']);
    await db.exec('set role ' + (who ? 'authenticated' : 'anon'));
    try { return await job(); } catch (e) { return { status: e.code === '42501' ? 403 : 400, body: { code: e.code, message: e.message, hint: e.hint || null, details: e.detail || null } }; } finally { await db.exec('reset role'); }
  });
  const split = s => { const r = []; let d = 0, c = ''; for (const x of s) { if (x === '(') d++; if (x === ')') d--; if (x === ',' && !d) { r.push(c); c = ''; } else c += x; } if (c) r.push(c); return r.map(x => x.trim()); };
  const pick = (t, sel, al) => split(sel || '*').map(x => { const m = x.match(/^([a-z_]+)\((.*)\)$/); if (!m) return x === '*' ? `${al}.*` : `${al}."${x}"`;
    const one = fks.find(f => f.t === t && f.f === m[1]), many = fks.find(f => f.t === m[1] && f.f === t), in2 = al + 'x';
    if (one) return `(select to_json(q) from (select ${pick(m[1], m[2], in2)} from public.${m[1]} ${in2} where ${in2}.id = ${al}."${one.c}") q) ${m[1]}`;
    if (many) return `(select coalesce(json_agg(q), '[]') from (select ${pick(m[1], m[2], in2)} from public.${m[1]} ${in2} where ${in2}."${many.c}" = ${al}.id) q) ${m[1]}`; throw new Error('no link between ' + t + ' and ' + m[1]); }).join(', ');
  const where = (q, al, args) => { const w = []; for (const [k, v] of q) { if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue;
    let [, not, op, val] = v.match(/^(not\.)?([a-z]+)\.(.*)$/s); const c = `${al}."${k}"`; let s; if (op === 'is') s = `${c} is ${val === 'null' ? 'null' : val}`; else if (op === 'in') { args.push(val.slice(1, -1).split(',').map(x => x.replace(/^"|"$/g, ''))); s = `${c}::text = any($${args.length}::text[])`; } else { args.push(val); s = `${c} ${{ eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }[op]} $${args.length}`; }
    w.push(not ? `not (${s})` : s); } return w.length ? ' where ' + w.join(' and ') : ''; };
  return { refused, objects, async answer(req) {
    const u = new URL(req.url()), m = req.method(), H = req.headers(), tok = (H.authorization || '').replace('Bearer ', ''); let who = '', aal = 'aal1', email = '';
    try { const c = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url')); who = c.sub || ''; aal = c.aal; email = c.email; } catch { /* the public key */ }
    const p = u.pathname, json = (status, body) => ({ status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }, body: body === undefined ? '' : JSON.stringify(body) });
    if (m === 'OPTIONS') return json(200, {});
    if (p === '/auth/v1/user') return who ? json(200, { id: who, aud: 'authenticated', role: 'authenticated', email, email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {}, identities: [], factors: aal === 'aal2' ? [{ id: 'f1', status: 'verified', factor_type: 'totp' }] : [], created_at: '2026-12-01T00:00:00Z' }) : json(401, { message: 'no' });
    if (p.startsWith('/auth/')) return json(200, {});
    if (p.startsWith('/storage/v1/object')) {
      if (m === 'DELETE') { const names = JSON.parse(req.postData() || '{}').prefixes || []; const r = await as(who, aal, async () => ({ rows: (await db.query(`delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name`, [p.split('/')[4], names])).rows })); (r.rows || []).forEach(x => objects.delete(p.split('/')[4] + '/' + x.name)); return json(r.status || 200, r.rows || r.body); }
      const [, bucket, name] = p.replace(/^\/storage\/v1\/object\/(authenticated\/)?/, '/').match(/^\/([^/]+)\/(.+)$/);
      if (m === 'GET') { const r = await as(who, aal, async () => ({ rows: (await db.query(`select 1 from storage.objects where bucket_id = $1 and name = $2`, [bucket, name])).rows })); const o = objects.get(bucket + '/' + name); return r.rows?.length && o ? { status: 200, headers: { 'content-type': o.type, 'access-control-allow-origin': '*' }, body: o.data } : json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }); }
      const r = await as(who, aal, async () => { const had = (await db.query(`select id from storage.objects where bucket_id = $1 and name = $2`, [bucket, name])).rows.length; if (had && H['x-upsert'] === 'true') await db.query(`update storage.objects set name = name where bucket_id = $1 and name = $2`, [bucket, name]); else await db.query(`insert into storage.objects (bucket_id, name) values ($1, $2)`, [bucket, name]); return { status: 200, body: { Key: bucket + '/' + name, Id: 'x' } }; });
      if (r.status !== 200) refused.push('upload ' + name + ': ' + r.body.message); else { const raw = req.postDataBuffer(), at = raw.indexOf('\r\n\r\n', raw.indexOf('filename=')); objects.set(bucket + '/' + name, { type: 'image/webp', data: at > 0 ? raw.subarray(at + 4, raw.lastIndexOf('\r\n--')) : raw }); }
      return json(r.status, r.body);
    }
    const rpc = p.match(/^\/rest\/v1\/rpc\/(.+)$/); let r;
    if (rpc) { const a = JSON.parse(req.postData() || '{}'), k = Object.keys(a), f = (procs[rpc[1]] || []).find(f => k.every(x => f.a.some(y => y.n === x)));
      r = !f ? { status: 404, body: { code: 'PGRST202', message: 'Could not find the function ' + rpc[1] + '(' + k + ')' } } : await as(who, aal, async () => {
        const list = f.a.filter(x => k.includes(x.n)), from = list.length ? ` from json_to_record($1::json) r(${list.map(x => `"${x.n}" ${x.t}`).join(', ')})` : '', arg = list.map(x => `"${x.n}" => r."${x.n}"`).join(', '), par = list.length ? [JSON.stringify(a)] : [];
        const table = f.s || f.y === 'record' || f.k === 'c';
        if (table) { const x = (await db.query(list.length ? `select to_json(z) j${from}, lateral public.${rpc[1]}(${arg}) z` : `select to_json(z) j from public.${rpc[1]}() z`, par)); const w = x.rows.map(o => o.j); return { status: 200, body: f.s ? w : w[0] ?? null, q: 1 }; }
        const x = (await db.query(`select to_json(public.${rpc[1]}(${arg})) x${from}`, par)).rows[0]; return f.y === 'void' ? { status: 204 } : { status: 200, body: x ? x.x : null }; });
      if (r.status >= 400) refused.push(rpc[1] + ': ' + r.body.message);
      return json(r.status, r.body); }
    const t = p.replace('/rest/v1/', ''), args = [], q = [...u.searchParams];
    r = await as(who, aal, async () => {
      const sel = u.searchParams.get('select'); let rows;
      if (m === 'GET') { const ord = (u.searchParams.get('order') || '').split(',').filter(Boolean).map(o => { const [c, ...d] = o.split('.'); return `b."${c}" ${d.includes('desc') ? 'desc' : 'asc'}${d.includes('nullsfirst') ? ' nulls first' : d.includes('nullslast') ? ' nulls last' : ''}`; }).join(', '); const w = where(q, 'b', args);
        rows = (await db.query(`select to_json(z) j from (select ${pick(t, sel, 'b')} from public.${t} b${w}${ord ? ' order by ' + ord : ''}${u.searchParams.get('limit') ? ' limit ' + +u.searchParams.get('limit') : ''}${u.searchParams.get('offset') ? ' offset ' + +u.searchParams.get('offset') : ''}) z`, args)).rows.map(x => x.j); }
      else if (m === 'DELETE') { const w = where(q, 'b', args); rows = (await db.query(`delete from public.${t} b${w}`, args)).rows; }
      else { const b = JSON.parse(req.postData()), list = Array.isArray(b) ? b : [b], k = Object.keys(list[0]); for (const x of k) if (!cols[t][x]) throw Object.assign(new Error(`Could not find the '${x}' column of '${t}'`), { code: 'PGRST204' });
        args.push(JSON.stringify(list)); const rec = `json_to_recordset($1::json) r(${k.map(x => `"${x}" ${cols[t][x]}`).join(', ')})`, back = /return=representation/.test(H.prefer || '') ? ' returning to_json(b.*) j' : '';
        const sql = m === 'POST' ? `insert into public.${t} as b (${k.map(x => `"${x}"`).join(', ')}) select ${k.map(x => `r."${x}"`).join(', ')} from ${rec}${back}` : `update public.${t} b set ${k.map(x => `"${x}" = r."${x}"`).join(', ')} from ${rec}${where(q, 'b', args)}${back}`; rows = (await db.query(sql, args)).rows.map(x => x.j); if (!back) return { status: m === 'POST' ? 201 : 204 }; }
      if (/vnd\.pgrst\.object/.test(H.accept || '')) return rows.length === 1 ? { status: 200, body: rows[0] } : { status: 406, body: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: rows.length + ' rows' } };
      return { status: m === 'DELETE' ? 204 : 200, body: m === 'DELETE' ? undefined : rows }; });
    if (r.status >= 400) refused.push(m + ' ' + t + ': ' + r.body.message);
    return json(r.status, r.body);
  } };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const db = new PGlite();
  await db.exec(fs.readFileSync(ROOT + '/supabase/tests/rls_test.mjs', 'utf8').match(/await db\.exec\(`\n([\s\S]*?)`\);/)[1]);
  for (const f of fs.readdirSync(ROOT + '/supabase/migrations').sort()) await db.exec(fs.readFileSync(ROOT + '/supabase/migrations/' + f, 'utf8'));
  await db.exec(fs.readFileSync(ROOT + '/supabase/seed/legal_documents.sql', 'utf8'));
  const srv = await makeServer(db), one = async (q, a) => (await db.query(q, a)).rows[0];
  const user = async (email, name) => (await one(`insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ($1, now(), $2) returning id`, [email, JSON.stringify({ full_name: name })])).id;
  const ORG = await user('obsidiancup.official@gmail.com', 'Organiser'), CAP = await user('cap@example.com', 'Nadia Karim'), P = [];
  const b = await chromium.launch(), errs = [];
  const open = async (who, email, { aal = 'aal1', w = 375 } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: 900 }, serviceWorkers: 'block', timezoneId: 'America/New_York' });   // the times on the page must be Dhaka times, wherever the phone is
    const exp = Math.floor(Date.now() / 1000) + 7200, now = exp - 7200, jwt = ['{"alg":"HS256","typ":"JWT"}', JSON.stringify({ sub: who, aal, email, role: 'authenticated', exp, iat: now, amr: [{ method: aal === 'aal2' ? 'totp' : 'password', timestamp: now }], session_id: who })].map(x => Buffer.from(x).toString('base64url')).join('.') + '.c2ln';
    const ses = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 7200, expires_at: exp, user: { id: who, email, aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {}, identities: [], factors: aal === 'aal2' ? [{ id: 'f1', status: 'verified', factor_type: 'totp' }] : [], email_confirmed_at: '2026-12-01T00:00:00Z', created_at: '2026-12-01T00:00:00Z' } };
    await c.addInitScript(([l, s]) => { localStorage.setItem('oc_lang', l); const k = 'sb-' + 'mpxcoipozjnqkjwtondm' + '-auth-token'; if (!localStorage[k]) localStorage.setItem(k, JSON.stringify(s)); }, [LANG, ses]);
    await c.route(/supabase\.co\//, async r => { try { await r.fulfill(await srv.answer(r.request())); } catch (e) { say(false, 'the copy of Supabase: ' + r.request().url(), e.message); await r.abort(); } });
    await c.route(/googletagmanager|challenges/, r => r.abort());
    await c.route('**/js/config.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace(/turnstileSiteKey:\s*"[^"]*"/, 'turnstileSiteKey: ""') }); });
    const p = await c.newPage(); p.setDefaultTimeout(9000); p.asked = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { p.asked.push(d.message()); d.accept(); }); return p;
  };
  const view = (p, v) => p.waitForSelector(`[data-view="${v}"]:not([hidden])`);
  const shot = (p, n) => p.screenshot({ path: `${OUT}/real-${LANG}-${n}.png`, fullPage: true });
  const pic = Buffer.from((await (async () => { const p = await b.newPage(); const d = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 1100; const x = c.getContext('2d'); x.fillStyle = '#8899aa'; x.fillRect(0, 0, 900, 1100); x.fillStyle = '#223'; x.beginPath(); x.arc(450, 450, 220, 0, 7); x.fill(); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; }); await p.close(); return d; })()), 'base64');
  const file = n => ({ name: n + '.jpg', mimeType: 'image/jpeg', buffer: pic });
  const step = async (m, f) => { try { const x = await f(); say(x !== false, m, x === false ? srv.refused.slice(-3) : ''); return true; } catch (e) { say(false, m, [e.message.slice(0, 300), srv.refused.slice(-3)]); throw e; } };
  const until = async (q, a, good) => { for (let i = 0; i < 40; i++) { const r = await one(q, a); if (r && good(r)) return true; await new Promise(x => setTimeout(x, 150)); } return false; };
  let c, o;
  try {
    // ---------- the organiser sets up a tournament ----------
    o = await open(ORG, 'obsidiancup.official@gmail.com', { aal: 'aal2', w: 1280 });
    await step('organiser page opens', async () => { await o.goto(U + '/pages/admin.html'); await o.waitForSelector('#admApp:not([hidden])'); });
    await step('a new tournament is saved', async () => { await o.click('#evNew'); const F = (n, v) => o.fill(`#evNewForm [name=${n}]`, v); await F('name', 'Practice Cup'); await F('starts_on', day(30)); await F('ends_on', day(32)); await F('venue', 'Test Hall'); await F('fee_bdt', '100'); await F('pay_by', day(20)); await F('payment_number', '01700000000'); await o.evaluate(() => { const x = document.querySelector('#evNewForm [type=submit]'); x.click(); x.click(); x.click(); }); await o.waitForSelector('[data-ev-open]'); return (await one('select count(*)::int n from public.events')).n === 1; });
    await step('three presses made one tournament; what is being typed stays when the list is drawn again', async () => { await o.click('[data-ev-open]'); await o.fill('.cat-form [name=name]', 'Half typed'); await o.evaluate(() => document.dispatchEvent(new CustomEvent('oc:language'))); const kept = await o.inputValue('.cat-form [name=name]'); await o.click('#evNew'); await o.fill('#evNewForm [name=name]', 'Second'); await o.evaluate(() => document.dispatchEvent(new CustomEvent('oc:language'))); const two = await o.inputValue('#evNewForm [name=name]'); await o.click('#evNewForm [data-ev-cancel]'); await o.click('[data-ev-open]'); return kept === 'Half typed' && two === 'Second' && (await one('select count(*)::int n from public.events')).n === 1; });
    await step('a category is added', async () => { await o.click('[data-ev-open]'); await o.waitForSelector('.cat-form'); await o.fill('.cat-form [name=name]', 'Girls, open age'); await o.selectOption('.cat-form [name=gender]', 'female'); await o.click('.cat-form [type=submit]'); return await until('select count(*)::int n from public.event_categories', [], r => r.n === 1) && !!(await o.waitForSelector('[data-cat-edit]')); });
    await step('registration opens', async () => { await o.selectOption('.ev-status', 'open'); return until('select status from public.events', [], r => r.status === 'open'); });
    // ---------- a new player, from the first screen ----------
    c = await open(CAP, 'cap@example.com');
    await step('agreements are asked and saved', async () => { await c.goto(U + '/pages/account.html'); await view(c, 'consent'); for (const i of ['#cTerms', '#cPrivacy', '#cDob']) await c.check(i); await c.click('#consentBtn'); await view(c, 'sports'); });
    await step('the sport is saved', async () => { await c.check('[data-pick-sport][value="volleyball"]'); await c.click('#sportsBtn'); await view(c, 'required'); });
    await step('the details are saved', async () => { await c.fill('#r_name', 'Nadia Karim'); await c.fill('#r_dob', '2003-03-04'); await c.selectOption('#r_gender', 'female'); await c.fill('#f_rphone', '01711000000'); await c.fill('#r_college', 'University of Dhaka'); await c.click('#reqBtn'); await view(c, 'level'); });
    await step('the level answers are saved', async () => { for (const [k, v] of [['national', 'false'], ['league', 'none'], ['service', 'false'], ['district', 'false'], ['bksp', 'never'], ['abroad', 'false'], ['former', 'false']]) { const l = c.locator(`label:has(input[name="lv_${k}"][value="${v}"])`); if (await l.count()) await l.click(); else console.log('no answer', k, v, await c.$$eval(`input[name="lv_${k}"]`, x => x.map(y => y.value))); } await c.check('#lvPromise'); await c.click('#lvBtn'); await c.waitForSelector('#lvResult:not([hidden])'); await c.click('#lvContinue'); await view(c, 'history'); });
    await step('first time here: the account opens', async () => { await c.click('#hiNo'); await view(c, 'app'); });
    await step('the profile photo is uploaded', async () => { await c.goto(U + '/pages/account.html#profile'); await c.waitForSelector('#p-profile:not([hidden])'); await c.waitForTimeout(600); const inp = c.locator('.pp-photo-card input[type=file], #photoInput, input[type=file][accept*=image]').first(); await inp.setInputFiles(file('me')); await c.waitForTimeout(700); for (const s of ['#cropSave', '[data-crop-save]', 'dialog[open] .acct-btn:not(.acct-btn-ghost)']) if (await c.locator(s).first().isVisible().catch(() => false)) { await c.locator(s).first().click(); break; } return until('select avatar_version v from public.profiles where id = $1', [CAP], r => r.v > 0); });
    await step('the ID photo is sent', async () => { await c.reload(); await c.waitForSelector('#idForm:not([hidden])'); await c.selectOption('#idType', 'nid'); await c.setInputFiles('#idFile1', file('id')); await c.waitForTimeout(400); await c.click('#idSend'); return until('select count(*)::int n from public.id_submissions where player_id = $1', [CAP], r => r.n === 1); });
    await shot(c, 'profile');
    await step('a team is started', async () => { await c.goto(U + '/pages/account.html#team'); await c.waitForSelector('[data-tm=read]'); await c.click('[data-tm=read]'); await c.waitForSelector('#tmCat'); await c.selectOption('#tmCat', { index: 1 }); await c.fill('#tmName', 'Night Owls'); for (const x of await c.$$('#tmStartForm [data-agree]')) await x.check(); await c.click('#tmStartForm [type=submit]'); await c.waitForSelector('.th-hero'); });
    const code = (await one('select join_code j from public.teams')).j;
    // ---------- five more players: their accounts are ready, they join with the link ----------
    for (let i = 0; i < 5; i++) { const id = await user(`p${i}@example.com`, 'Player ' + 'ABCDE'[i]); P.push(id);
      await db.query(`select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false)`);
      await db.query(`update public.profiles set legal_name = $2, date_of_birth = '2002-05-06', gender = 'female', phone = $3, college = 'Test College', sports = '{volleyball}', avatar_version = 1, photo_ok = true, verified_at = now(), lvl_answered_at = now(), lvl_national = false, lvl_service = false, lvl_league = 'none', lvl_district = false, lvl_bksp = 'never', lvl_abroad = false, played_before = false where id = $1`, [id, 'Player ' + 'ABCDE'[i], '+880171100001' + i]);
      for (const k of ['terms', 'privacy', 'dob_declaration']) await db.query(`insert into public.consent_records (user_id, doc_key, doc_version, doc_lang, choice, context) select $1, $2, version, 'en', 'accepted', 'signup' from public.legal_documents where key = $2 order by version desc limit 1`, [id, k]);
      await step('player ' + (i + 1) + ' asks to join with the link', async () => { const p = await open(id, `p${i}@example.com`); await p.goto(U + '/pages/account.html?join=' + code); await p.waitForTimeout(900); if (await p.isVisible('[data-view="consent"]')) { for (const k of ['#cTerms', '#cPrivacy', '#cDob']) if (await p.isVisible(k)) await p.check(k); await p.click('#consentBtn'); } await p.waitForSelector('[data-tm=read]').catch(async e => { await shot(p, 'stop-p'); console.log(await p.evaluate(() => [...document.querySelectorAll('[data-view]')].filter(x => !x.hidden).map(x => x.dataset.view + ': ' + x.innerText.slice(0, 300)).join())); throw e; }); await p.click('[data-tm=read]'); await p.waitForSelector('[data-tm=join]'); for (const x of await p.$$('.tm-join [data-agree]')) await x.check(); await p.click('[data-tm=join]'); await p.waitForSelector('.th-hero'); if (!i) await shot(p, 'asked'); await p.context().close(); }); }
    await step('the captain accepts them', async () => { await c.reload(); await c.waitForSelector('.th-hero'); for (let i = 0; i < 5; i++) { await c.waitForSelector('[data-tm=accept], [data-tm=approve]'); await c.locator('[data-tm=accept], [data-tm=approve]').first().click(); await c.waitForTimeout(700); } return until(`select count(*)::int n from public.team_members where status = 'approved'`, [], r => r.n === 6); });
    await step('no paying before the captain\'s own ID is checked', async () => !(await c.$('.tm-payform')) && !/01700000000/.test(await c.textContent('#teamApp')));
    await shot(c, 'team-waits');
    // ---------- the organiser checks the ID and the photo ----------
    await step('the organiser sees the ID and approves it', async () => { await o.reload(); await o.waitForSelector('[data-qpanel=ids] [data-q=approve]'); await o.waitForTimeout(800); say(await o.$$eval('[data-qpanel=ids] img', x => x.length > 0 && x.every(i => i.naturalWidth > 0)), 'and the photos can really be seen'); await shot(o, 'id-queue'); await o.click('[data-qpanel=ids] [data-q=approve]'); return until('select verified_at v from public.profiles where id = $1', [CAP], r => !!r.v); });
    await step('the ID photo is gone afterwards', async () => until(`select count(*)::int n from storage.objects where bucket_id <> 'avatars'`, [], r => r.n === 0));
    await step('the profile photo is approved', async () => { const r = await one('select photo_ok from public.profiles where id = $1', [CAP]); if (r.photo_ok) return true; await o.click('[data-qtab=photos]'); await o.click('[data-qpanel=photos] [data-q=approve]'); return until('select photo_ok from public.profiles where id = $1', [CAP], r => r.photo_ok === true); });
    await step('now the captain can pay', async () => { await c.reload(); await c.waitForSelector('.th-hero'); await c.evaluate(() => document.querySelectorAll('.th details').forEach(d => { d.open = true; })); await c.waitForSelector('.tm-payform'); await shot(c, 'team-pays'); say(/11:59\s?pm|রাত ১১:৫৯/i.test(await c.textContent('.tm-pay')), 'the deadline is shown in Dhaka time, also on a phone abroad', await c.textContent('.tm-deadline')); await c.fill('.tm-payform [name=txid]', '9ab3kd82lq'); await c.fill('.tm-payform [name=last4]', '1234'); await c.click('.tm-payform [type=submit]'); return until('select count(*)::int n from public.team_payments', [], r => r.n === 1); });
    await step('the organiser marks it as received, the team is in', async () => { await o.reload(); await o.click('[data-qtab=payments]'); await o.waitForSelector('[data-pay-ok]'); await o.click('[data-pay-ok]'); return until('select status s from public.teams', [], r => r.s === 'confirmed'); });
    await step('the captain sees the confirmed place and the invoice', async () => { await c.reload(); await c.waitForSelector('.th-hero'); await c.evaluate(() => document.querySelectorAll('.th details').forEach(d => { d.open = true; })); await shot(c, 'team-in'); return !!(await c.$('.th-invoice')); });
    await step('the match-day list has all six', async () => { await o.click('[data-ev-open]'); await o.click('[data-ev-sheet]'); await o.waitForSelector('#evSheetBox .sheet-team'); await shot(o, 'sheet'); return await o.locator('#evSheetBox tbody tr').count() === 6; });
    await step('nobody was told "no" by the database on the way', async () => srv.refused.length === 0);
  } catch (e) { bad++; console.log('stopped:', e.message.slice(0, 200)); if (c) await shot(c, 'stop-c'); if (o) await shot(o, 'stop-o'); }
  say(!errs.length, 'no script errors', errs); if (srv.refused.length) console.log('refused:', srv.refused);
  await b.close(); await db.close(); console.log(bad ? bad + ' FAILED' : 'all good'); process.exitCode = bad ? 1 : 0;
})();
