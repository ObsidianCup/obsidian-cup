// Do the pages and the database still speak the same language? Every database function the pages and the email jobs call
// must exist, take exactly these arguments and be allowed for that caller; every column they read must be readable.
// Also: no function a stranger may call, none without a fixed search path, no table without row rules.
// Run (from a folder with @electric-sql/pglite installed):  node contract_test.mjs <repo-root>
import { PGlite } from '@electric-sql/pglite'; import fs from 'node:fs'; import path from 'node:path';
const root = process.argv[2] || '.', read = f => fs.readFileSync(path.join(root, f), 'utf8'), db = new PGlite();
let fail = 0; const bad = (...x) => { fail++; console.log('  FAIL ', ...x); };
await db.exec(read('supabase/tests/rls_test.mjs').match(/await db\.exec\(`\n([\s\S]*?)`\);/)[1]);
for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).sort()) await db.exec(read('supabase/migrations/' + f));
const rows = async q => (await db.query(q)).rows, list = (d, e) => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith(e)).map(f => d + '/' + f);
const files = [...list('js', '.js'), ...list('scripts/email', '.mjs').filter(f => !/test/.test(f))];
const procs = await rows(`select proname n, pronargs a, pronargdefaults d, coalesce(proargnames, '{}') names, prosecdef sec, coalesce(proconfig::text, '') cfg,
  has_function_privilege('authenticated', p.oid, 'execute') player, has_function_privilege('anon', p.oid, 'execute') stranger, has_function_privilege('service_role', p.oid, 'execute') job
  from pg_proc p where pronamespace = 'public'::regnamespace`);
let calls = 0;
for (const f of files) { const s = read(f); for (const m of s.matchAll(/rpc\(\s*['"]([a-z_]+)['"]\s*(,\s*\{)?/g)) {
  calls++; const keys = [];
  if (m[2]) { let i = m.index + m[0].length, depth = 1, top = ''; while (depth && i < s.length) { const c = s[i++]; if ('({['.includes(c)) depth++; if (')}]'.includes(c)) depth--; top += depth === 1 ? c : ' '; } for (const k of top.matchAll(/(?:^|,)\s*([a-z_]+)\s*(?=[:,\s]|$)/g)) keys.push(k[1]); }
  const same = procs.filter(p => p.n === m[1]), fit = same.filter(p => { const all = p.names.slice(0, p.a); return keys.every(k => all.includes(k)) && all.slice(0, p.a - p.d).every(k => keys.includes(k)); });
  if (!same.length) bad(f, m[1], 'is not in the database'); else if (!fit.length) bad(f, m[1], 'is called with', keys.join(', ') || 'nothing');
  else if (!fit.some(p => f.startsWith('js/') ? p.player : p.job)) bad(f, 'may not call', m[1]);
} }
let reads = 0; await db.exec('set role authenticated');
for (const f of list('js', '.js')) for (const m of read(f).matchAll(/from\('([a-z_]+)'\)\.select\('([^']+)'/g)) {
  reads++; const parts = [...m[2].matchAll(/([a-z_]+)\(([^()]*)\)/g)].map(x => [x[1], x[2]]); parts.push([m[1], m[2].replace(/([a-z_]+)\(([^()]*)\)/g, '').split(',').map(x => x.trim()).filter(Boolean).join(', ')]);
  for (const [t, c] of parts) if (c) await db.query(`select ${c} from public.${t} limit 1`).catch(e => bad(f, t, c, e.message));
}
await db.exec('reset role');
if (calls < 60 || reads < 20) bad('too few calls found to be a real check', calls, reads);
for (const p of procs) { if (p.stranger) bad(p.n, 'can be called by strangers'); if (p.sec && !/search_path/.test(p.cfg)) bad(p.n, 'has no fixed search path'); }
for (const t of await rows(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity`)) bad(t.relname, 'has no row rules');
console.log(`${calls} calls and ${reads} reads checked, ${fail} wrong`); process.exit(fail ? 1 : 0);
