import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import pg from 'pg';
import { postgres, redisServer, fakeClaude, program, person, freePort, until, wait } from './services.mjs'; import { migrate } from '../src/migrate.js';
let db, redis, claude, google, env, a, b, w, q; const made = [], start = async (f, e) => { const x = await program(f, { ...env, ...e }, { port: await freePort(), ops: await freePort() }); made.push(x); return x; };
const ME = { name: 'Sara', sex: 'f', born: 1988, cm: 164, kg: 80.2, level: 'light', pace: 'mid', goal: 'lose', care: false, color: 0, cal: 'g', week: 0, made: 1 }, day = new Date().toISOString().slice(0, 10), meal = (id, kcal) => ({ [id]: { id, at: 1, slot: 'l', name: 'Ghormeh sabzi stew', food: 'ghormeh', qty: 1, unit: 'serving', g: 260, kcal, p: 20, c: 10, f: 20 } });
const join = async (base, name = 'user' + Math.random().toString(36).slice(2, 9), password = 'a good long pass 123') => { const p = person(base); const r = await p.post('/api/auth/register', { username: name, password }); assert.equal(r.status, 201, JSON.stringify(r.body)); return Object.assign(p, { name, password }); };
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300000, 7)]), photo = (buf = JPG, hint = 'only half') => { const f = new FormData(); f.append('hint', hint); f.append('photo', new Blob([buf], { type: 'image/jpeg' }), 'meal.jpg'); return f; };

before(async () => {
  [db, redis, claude] = await Promise.all([postgres(), redisServer(), fakeClaude()]); await migrate(db.url, () => {}); await migrate(db.url, () => { throw new Error('ran twice'); });
  google = { codes: new Map(), seen: [] }; const gs = http.createServer(async (req, res) => { let b = ''; for await (const c of req) b += c; const f = new URLSearchParams(b); google.seen.push(Object.fromEntries(f)); const c = google.codes.get(f.get('code')); if (!c) { res.writeHead(400); return res.end('{}'); } res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'gid', exp: Date.now() / 1000 + 600, ...c })).toString('base64url')}.y` })); }); await new Promise(r => gs.listen(0, '127.0.0.1', r)); google.stop = () => { gs.closeAllConnections(); gs.close(); };
  env = { DATABASE_URL: db.url, REDIS_URL: redis.url, PUBLIC_URL: 'http://azi.test', SERVE_WEB: '1', ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_BASE_URL: claude.url, GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsecret', GOOGLE_AUTH_URL: 'https://google.test/auth', GOOGLE_TOKEN_URL: `http://127.0.0.1:${gs.address().port}/token`, WORKER_RECLAIM_MS: '1500' };
  [a, b, w] = await Promise.all([start('api.js'), start('api.js'), start('worker.js')]); q = new pg.Client({ connectionString: db.url }); await q.connect();
});
after(async () => { await Promise.all(made.map(x => x.stop())); await q?.end(); google?.stop(); claude?.stop(); redis?.stop(); db?.stop(); });

test('an account made on one server works on another', async () => {
  const p = await join(a.url), twin = person(b.url); twin.jar = p.jar; assert.equal((await twin.get('/api/me')).body.user.name, p.name);
  assert.equal((await twin.put('/api/profile', ME)).status, 200); assert.equal((await p.get('/api/me')).body.profile.name, 'Sara'); assert.equal((await person(a.url).get('/api/me')).status, 401);
  assert.equal((await twin.post('/api/auth/logout', {})).status, 200); assert.equal((await p.get('/api/me')).status, 401, 'signing out counts everywhere at once');
});
test('sign-in rules', async () => {
  const p = await join(a.url, 'Reza علي'), c = person(b.url); assert.equal((await c.post('/api/auth/register', { username: 'reza  علی', password: 'something-long' })).body.error, 'taken', 'look-alike names are one name');
  assert.equal((await c.post('/api/auth/login', { username: 'REZA علی', password: p.password })).status, 200); const x = person(a.url);
  assert.equal((await x.post('/api/auth/login', { username: 'reza علی', password: 'nope nope' })).body.error, 'bad_login'); assert.equal((await x.post('/api/auth/login', { username: 'nobody here', password: 'nope nope' })).body.error, 'bad_login');
  for (const [u, pw, e] of [['ab', 'long enough 1', 'bad_name'], ['good name', 'short', 'weak'], ['good name', 'password1', 'weak'], ['goodname12', 'GoodName12', 'weak'], ['<script>', 'long enough 1', 'bad_name']]) assert.equal((await x.post('/api/auth/register', { username: u, password: pw })).body.error, e, u);
});
test('cookies and passwords are kept safely', async () => {
  const p = person(a.url), r = await p.post('/api/auth/register', { username: 'cookie check', password: 'a good long pass 123' }), c = r.headers.getSetCookie()[0]; assert.match(c, /HttpOnly/); assert.match(c, /SameSite=Lax/); const u = (await q.query("SELECT pass_hash FROM users WHERE name_key = 'cookiecheck'")).rows[0]; assert.match(u.pass_hash, /^scrypt\$15\$8\$3\$/);
  const s = (await q.query('SELECT token_hash FROM sessions')).rows; assert.ok(!s.some(x => x.token_hash.toString('base64url') === p.jar.azi_sid || x.token_hash.toString() === p.jar.azi_sid));
});
test('guessing passwords is slowed down across servers', async () => {
  const p = await join(a.url); let codes = []; for (let i = 0; i < 11; i++) codes.push((await person(i % 2 ? a.url : b.url).post('/api/auth/login', { username: p.name, password: 'wrong guess ' + i }, { headers: { 'x-forwarded-for': '203.0.113.7' } })).status);
  assert.deepEqual(codes.slice(0, 8), Array(8).fill(401)); assert.deepEqual(codes.slice(8), [429, 429, 429]); assert.equal((await person(a.url).post('/api/auth/login', { username: p.name, password: p.password }, { headers: { 'x-forwarded-for': '198.51.100.9' } })).status, 200, 'the real person elsewhere still gets in');
});
test('requests from other sites are refused', async () => { const p = await join(a.url); assert.equal((await p.patch(`/api/days/${day}`, { w: 80 }, { headers: { 'x-requested-with': '' } })).status, 403); assert.equal((await p.get('/api/days', { headers: { origin: 'https://evil.test' }, raw: true })).headers.get('access-control-allow-origin'), null); });

test('two phones changing one day at the same moment lose nothing', async () => {
  const p = await join(a.url), other = person(b.url); other.jar = p.jar;
  const all = await Promise.all(Array.from({ length: 40 }, (_, i) => (i % 2 ? p : other).patch(`/api/days/${day}`, { limit: 2000, meals: meal('m' + i, i) }))); assert.ok(all.every(r => r.status === 200)); assert.deepEqual(all.map(r => r.body.rev).sort((x, y) => x - y), Array.from({ length: 40 }, (_, i) => i + 1), 'changes are numbered without gaps');
  const d = (await p.get('/api/days')).body.days[0]; assert.equal(Object.keys(d.meals).length, 40); assert.equal(d.date, day);
  await other.patch(`/api/days/${day}`, { meals: { m3: null } }); await other.patch(`/api/days/${day}`, { meals: { m3: null } }); const e = (await p.get('/api/days')).body.days[0]; assert.equal(Object.keys(e.meals).length, 39); assert.equal(e.meals.m4.name, 'Ghormeh sabzi stew');
});
test('syncing sends only what changed', async () => {
  const p = await join(a.url); await p.patch('/api/days/2026-01-02', { w: 80 }); await p.patch('/api/days/2026-01-03', { w: 81 }); const one = (await p.get('/api/days')).body; assert.equal(one.days.length, 2); assert.deepEqual((await p.get(`/api/days?since=${one.rev}`)).body, { rev: one.rev, days: [] });
  await p.patch('/api/days/2026-01-02', { closed: true }); const two = (await p.get(`/api/days?since=${one.rev}`)).body; assert.deepEqual(two.days, [{ date: '2026-01-02', w: 80, closed: true }]);
});
test('people never see each other', async () => {
  const p = await join(a.url), x = await join(a.url); await p.patch(`/api/days/${day}`, { w: 80 }); await p.post('/api/foods/mine', { id: 'me1', name: 'Aunt’s cake', k: 350, p: 0, c: 0, f: 0, s: [['serving', 100]] });
  assert.deepEqual((await x.get('/api/days')).body.days, []); assert.deepEqual((await x.get('/api/foods/mine')).body.foods, []); assert.equal((await p.get('/api/foods/mine')).body.foods[0].name, 'Aunt’s cake');
});
test('bad input is refused, not stored', async () => {
  const p = await join(a.url); for (const [d, x] of [['2026-02-30', { w: 80 }], ['1999-01-01', { w: 80 }], ['2099-01-01', { w: 80 }], [day, { w: 'x' }], [day, {}], [day, { role: 'admin' }], [day, { meals: { a: { kcal: 1e9 } } }], [day, { meals: { '../x': { kcal: 1 } } }], [day, { meals: { a: { html: '<b>' } } }]]) assert.equal((await p.patch(`/api/days/${d}`, x)).status, 400, JSON.stringify([d, x]));
  assert.equal((await p.patch(`/api/days/${day}`, { meals: { a: { name: 'x'.repeat(70000) } } })).status, 413); assert.deepEqual((await p.get('/api/days')).body.days, []);
  let last; for (let i = 0; i < 9 && last !== 413; i++) last = (await p.patch(`/api/days/${day}`, { meals: Object.fromEntries(Array.from({ length: 78 }, (_, k) => [`z${i}_${k}`, { name: 'é'.repeat(118) }])) })).status; assert.equal(last, 413, 'one day cannot grow without end');
});
test('a goal weight with its date travels too', async () => {
  const p = await join(a.url), twin = person(b.url); twin.jar = p.jar; const aim = { kg: 72, by: '2027-04-01', from: 80.2, since: '2026-12-28', kg0: 82, day0: '2026-11-01' };
  assert.equal((await p.put('/api/profile', { ...ME, aim })).status, 200); assert.deepEqual((await twin.get('/api/me')).body.profile.aim, aim);
  for (const x of [{ ...aim, kg: 'x' }, { ...aim, by: 'soon' }, { ...aim, kg: 2 }, { kg: 72, by: '2027-04-01' }, { ...aim, more: 1 }, 72]) assert.equal((await p.put('/api/profile', { ...ME, aim: x })).status, 400, JSON.stringify(x)); await p.put('/api/profile', ME); assert.equal((await twin.get('/api/me')).body.profile.aim, undefined);
});
test('the coach a person designed travels with them', async () => {
  const { PRESETS, fix } = await import('../../web/js/coach/look.js'), p = await join(a.url), twin = person(b.url); twin.jar = p.jar;
  for (const c of PRESETS) { assert.equal((await p.put('/api/profile', { ...ME, coach: c })).status, 200, c.name); assert.deepEqual(fix((await twin.get('/api/me')).body.profile.coach), c); }
  for (const c of ['Kian', { hair: '<script>' }, { skin: 1e9 }, { age: 1.5 }, { power: 'admin' }, { name: 'x'.repeat(40) }]) assert.equal((await p.put('/api/profile', { ...ME, coach: c })).status, 400, JSON.stringify(c)); await p.put('/api/profile', ME); assert.equal((await twin.get('/api/me')).body.profile.coach, undefined);
});
test('a swamped server says so at once, and recovers', async () => {
  const x = await start('api.js', { MAX_AT_ONCE: '3' }), held = Array.from({ length: 3 }, () => { const r = http.request(x.url + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': 100, 'x-requested-with': 'iron-azi' } }); r.on('error', () => {}); r.write('{'); return r; }), ask = () => fetch(x.url + '/api/me'); await wait(250);
  const t = Date.now(), no = await ask(); assert.equal(no.status, 503); assert.equal(no.headers.get('retry-after'), '2'); assert.deepEqual(await no.json(), { error: 'busy' }); assert.ok(Date.now() - t < 500); assert.match(await (await fetch(x.ops + '/metrics')).text(), /http_requests_in_flight\S* [34]\b/); held.forEach(r => r.destroy()); await until(async () => (await ask()).status === 401);
});
test('deleting an account removes everything', async () => {
  const p = await join(a.url), id = (await p.get('/api/me')).body.user.id; await p.patch(`/api/days/${day}`, { w: 80 }); await p.post('/api/foods/mine', { id: 'me1', name: 'x', k: 1, s: [['serving', 100]] }); assert.equal((await p.del('/api/me')).status, 200);
  for (const t of ['days', 'foods', 'sessions', 'identities']) assert.equal((await q.query(`SELECT count(*) FROM ${t} WHERE user_id = $1`, [id])).rows[0].count, '0', t);
});

test('Google sign-in: start on one server, finish on the other', async () => {
  const p = person(a.url), r = await p.get('/api/auth/google', { raw: true }), u = new URL(r.headers.get('location')); assert.equal(r.status, 302); assert.equal(u.searchParams.get('redirect_uri'), 'http://azi.test/api/auth/google/callback'); assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  google.codes.set('good', { sub: '42', nonce: u.searchParams.get('nonce') }); const back = person(b.url); back.jar = p.jar; const done = await back.get(`/api/auth/google/callback?code=good&state=${u.searchParams.get('state')}`, { raw: true }); assert.equal(done.headers.get('location'), '/'); const me = (await back.get('/api/me')).body; assert.equal(me.user.password, false);
  assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256', Buffer.from(google.seen.at(-1).code_verifier))).toString('base64url'), u.searchParams.get('code_challenge'));
  const again = person(a.url), v = new URL((await again.get('/api/auth/google', { raw: true })).headers.get('location')); google.codes.set('good2', { sub: '42', nonce: v.searchParams.get('nonce') }); await again.get(`/api/auth/google/callback?code=good2&state=${v.searchParams.get('state')}`, { raw: true }); assert.equal((await again.get('/api/me')).body.user.id, me.user.id, 'same person, same diary');
});
test('Google sign-in refuses forged answers', async () => {
  const go = async (claims, tamper = s => s) => { const p = person(a.url), u = new URL((await p.get('/api/auth/google', { raw: true })).headers.get('location')); google.codes.set('c', { sub: '9', nonce: u.searchParams.get('nonce'), ...claims }); const r = await p.get(`/api/auth/google/callback?code=c&state=${tamper(u.searchParams.get('state'))}`, { raw: true }); assert.equal(r.headers.get('location'), '/?signin=failed'); assert.equal((await p.get('/api/me')).status, 401); };
  await go({}, () => 'other'); await go({ nonce: 'x' }); await go({ aud: 'someone-else' }); await go({ iss: 'https://evil.test' }); await go({ exp: 1 });
});

test('photo: queued, estimated by a worker, then erased', async () => {
  const p = await join(a.url), n = claude.seen.length, r = await p.post('/api/ai/photo', photo()); assert.equal(r.status, 202, JSON.stringify(r.body)); const other = await join(a.url); assert.equal((await other.get(`/api/ai/jobs/${r.body.job}`)).status, 404, 'only the sender may ask');
  const twin = person(b.url); twin.jar = p.jar; const j = await until(async () => { const x = (await twin.get(`/api/ai/jobs/${r.body.job}`)).body; return x.state === 'done' && x; }); assert.equal(j.result.items[0].name, 'Gheymeh stew');
  const c = claude.seen[n]; assert.match(c.key, /test-key$/); assert.equal(c.body.model, 'claude-sonnet-5-6'); assert.equal(c.body.messages[0].content[0].source.media_type, 'image/jpeg'); assert.ok(Buffer.from(c.body.messages[0].content[0].source.data, 'base64').equals(JPG)); assert.match(c.body.messages[0].content[1].text, /only half/); assert.equal(c.body.output_config.format.type, 'json_schema');
  const { Redis } = await import('ioredis'), x = new Redis(redis.url); await until(async () => !(await x.keys('photo:*')).length); assert.equal(await x.xlen('photos'), 0); x.disconnect();
});
test('photo: other files are refused', async () => { const p = await join(a.url); assert.equal((await p.post('/api/ai/photo', photo(Buffer.from('<svg onload=alert(1)>'.repeat(20))))).status, 415); assert.equal((await p.post('/api/ai/photo', photo(Buffer.concat([JPG, Buffer.alloc(5e6)])))).status, 413); });
test('photo: a short outage at Claude is retried, a lasting one is reported', async () => {
  const p = await join(a.url), wait4 = async s => { const id = (await p.post('/api/ai/photo', photo())).body.job; return until(async () => { const x = (await p.get(`/api/ai/jobs/${id}`)).body; return x.state === s && x; }, 30000); };
  claude.mode = 'once'; assert.equal((await wait4('done')).result.items.length, 1); claude.mode = 'refusal'; assert.equal((await wait4('failed')).error, 'upstream_error'); claude.mode = 'busy'; assert.equal((await wait4('failed')).error, 'rate_limited'); claude.mode = 'ok';
});
test('photo: when a worker is killed mid-job, another finishes it', async () => {
  const p = await join(a.url); claude.mode = 'hang'; const n = claude.seen.length, id = (await p.post('/api/ai/photo', photo())).body.job; await until(() => claude.seen.length > n); w.p.kill('SIGKILL'); claude.mode = 'ok'; made.push(w = await program('worker.js', env, { ops: await freePort() }));
  const j = await until(async () => { const x = (await p.get(`/api/ai/jobs/${id}`)).body; return x.state === 'done' && x; }, 20000); assert.equal(j.result.items[0].kcal, 360);
});
test('photo: a slow answer is not asked for twice', async () => {
  const p = await join(a.url), n = claude.seen.length; claude.delay = 4500; const id = (await p.post('/api/ai/photo', photo())).body.job; // three times longer than a worker may be silent
  const j = await until(async () => { const x = (await p.get(`/api/ai/jobs/${id}`)).body; return x.state === 'done' && x; }, 20000); claude.delay = 0; assert.equal(j.result.items.length, 1); assert.equal(claude.seen.length, n + 1);
});
test('text estimates are shared between people and limited per person', async () => {
  const p = await join(a.url), n = claude.seen.length; assert.equal((await p.post('/api/ai/text', { text: 'grandma’s special soup' })).body.items[0].kcal, 360); assert.equal((await (await join(b.url)).post('/api/ai/text', { text: ' grandma’s  special soup ' })).status, 200); assert.equal(claude.seen.length, n + 1);
  let s; for (let i = 0; i < 41; i++) s = await p.post('/api/ai/text', { text: 'dish number ' + i }); assert.equal(s.status, 429); assert.equal(s.body.error, 'rate_limited');
});

test('the page is served with a strict policy', async () => {
  const r = await fetch(a.url + '/'); assert.match(await r.text(), /Iron Azi/); assert.match(r.headers.get('content-security-policy'), /default-src 'self'/); assert.match(await (await fetch(a.url + '/js/config.js')).text(), /api: '\/api'/); assert.equal((await fetch(a.url + '/../server/package.json')).status, 404); assert.equal((await fetch(a.url + '/api/nothing')).status, 404);
  const v = await fetch(a.url + '/media/ex/squat.mp4', { headers: { range: 'bytes=0-99' } }); assert.equal(v.status, 206); assert.equal((await v.arrayBuffer()).byteLength, 100);
});
test('health and metrics are on their own port', async () => { assert.equal((await fetch(a.ops + '/livez')).status, 200); assert.match(await (await fetch(a.ops + '/metrics')).text(), /http_request_duration_seconds_count/); assert.equal((await fetch(a.url + '/metrics')).status, 404); });
test('the diary works on without Redis', async () => {
  const p = await join(a.url); redis.stop(); await wait(300); const t = Date.now(); assert.equal((await p.patch(`/api/days/${day}`, { w: 79 })).status, 200); assert.equal((await p.get('/api/days')).body.days[0].w, 79); assert.equal((await person(b.url).post('/api/auth/login', { username: p.name, password: p.password })).status, 200); assert.ok(Date.now() - t < 5000, `${Date.now() - t} ms`); assert.equal((await fetch(a.ops + '/readyz')).status, 200);
  let c; for (let i = 0; i < 9; i++) c = (await person(b.url).post('/api/auth/login', { username: p.name, password: 'wrong guess ' + i }, { headers: { 'x-forwarded-for': '203.0.113.99' } })).status; assert.equal(c, 429, 'guessing stays limited'); await redis.restart(); await until(async () => (await p.post('/api/ai/photo', photo())).status === 202);
});
test('a server leaves without dropping requests', async () => {
  const x = await start('api.js', { DRAIN_MS: '400' }), p = await join(x.url); const busy = Array.from({ length: 30 }, () => p.patch(`/api/days/${day}`, { w: 80 })); x.p.kill('SIGTERM'); await wait(100); assert.equal((await fetch(x.ops + '/readyz')).status, 503); assert.ok((await Promise.all(busy)).every(r => r.status === 200)); assert.equal((await p.get('/api/days')).status, 200, 'still answering while the balancer moves on'); assert.equal(await x.gone, 0);
});
