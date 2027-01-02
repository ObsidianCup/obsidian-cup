// Runs the tests by themselves: every push to main (.github/workflows/tests.yml), or by hand:
//   npm ci --prefix scripts/site-tests && node scripts/site-tests/run-all.js <folder for screenshots> [group]
// Serves the site itself on localhost:8765. A test that fails is tried once more on its own, so that a slow
// moment of the computer is not an alarm. Ends with the names of the tests that really failed.
const { spawn } = require('child_process'), fs = require('fs'), http = require('http'), path = require('path');
const ROOT = path.join(__dirname, '../..'), OUT = path.resolve(process.argv[2] || '/tmp/oc-shots'), ONLY = process.argv[3] || '';
const GROUPS = {
  rules: ['db:rls_test', 'db:backup_test', 'db:health_test', 'db:contract_test', 'mail:sender_test', 'score-engine-test'],
  pages: ['full-audit', 'motion-checks', 'cookie-checks', 'swipe-checks', 'tilt-checks'],
  phones: ['phone-checks', 'bad-day-checks', 'signup-checks', 'login-error-checks'],
  account: ['account-flows', 'more-checks', 'team-checks', 'hub-checks', 'ease-checks', 'stories-checks', 'admin-checks', 'events-checks', 'real-checks en'],
  quality: ['quality-checks', 'parent-checks', 'real-checks bn'],
  scoring: ['score-checks pages-en', 'score-checks pages-bn', 'score-checks duo', 'score-checks captains', 'offline-checks'],
};
if (ONLY && !GROUPS[ONLY]) { console.log('No such group: ' + ONLY + '. Groups: ' + Object.keys(GROUPS).join(', ')); process.exit(1); }
const MODULES = process.env.TEST_MODULES || path.join(__dirname, 'node_modules');
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', pdf: 'application/pdf', mp4: 'video/mp4', md: 'text/markdown; charset=utf-8', xml: 'application/xml', txt: 'text/plain' };
const server = http.createServer((q, r) => {
  let f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(ROOT + path.sep)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(e ? 'not found' : d); });
});
// the database tests look for their tools beside themselves
const dbDir = path.join(MODULES, '.oc-db'); fs.mkdirSync(dbDir, { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, 'supabase/tests'))) fs.copyFileSync(path.join(ROOT, 'supabase/tests', f), path.join(dbDir, f));
const env = { ...process.env, NODE_PATH: MODULES, PGLITE: path.dirname(MODULES), AXE: path.join(MODULES, 'axe-core/axe.min.js') };
function one(name) {
  const [t, part = ''] = name.split(' '), [kind, file] = t.includes(':') ? t.split(':') : ['', t], dir = path.join(OUT, name.replace(/\W+/g, '-'));
  fs.mkdirSync(path.join(dir, 'shots2'), { recursive: true });
  const [args, cwd] = kind === 'db' ? [[path.join(dbDir, file + '.mjs'), ROOT], dbDir] : kind === 'mail' ? [[file + '.mjs'], path.join(ROOT, 'scripts/email')]
    : [[path.join(__dirname, file + '.js'), dir, ...(part ? [part] : [])], ROOT];
  return new Promise((done) => {
    let text = ''; const at = Date.now(), p = spawn(process.execPath, args, { cwd, env }), t = setTimeout(() => { text += '\nFAIL  took longer than 7 minutes'; p.kill('SIGKILL'); }, 420e3);
    p.stdout.on('data', (d) => { text += d; }); p.stderr.on('data', (d) => { text += d; });
    p.on('close', (code) => { clearTimeout(t);
      const lines = text.split('\n').filter((l) => /^\s*FAIL\b/.test(l)), bad = code !== 0 || lines.length > 0;   // some older tests only print FAIL
      done({ name, bad, secs: Math.round((Date.now() - at) / 1000), why: lines.length ? lines.slice(0, 12) : text.trim().split('\n').slice(-12) }); });
  });
}
const tell = (r, again) => { console.log(`${r.bad ? 'FAIL ' : 'ok   '} ${r.name} (${r.secs} s)${again ? ', second try' : ''}`); if (r.bad) r.why.forEach((l) => console.log('        ' + l.slice(0, 300))); };
server.listen(8765, async () => {
  const jobs = ONLY ? [...GROUPS[ONLY]] : Object.values(GROUPS).flat(), again = [], lost = [];
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const r = await one(jobs.shift()); tell(r); if (r.bad) again.push(r.name); } }));
  for (const n of again) { const r = await one(n); tell(r, true); if (r.bad) lost.push(n); }
  server.close(); server.closeAllConnections();
  console.log(lost.length ? `\nFailed: ${lost.join(', ')}` : '\nAll tests passed.');
  process.exitCode = lost.length ? 1 : 0;
});
