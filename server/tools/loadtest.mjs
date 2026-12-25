// Plays many people using the app at once and reports speed and errors. Needs the file written by seed.mjs.
//   node tools/loadtest.mjs --url http://localhost:8080 --sessions sessions.json --people 200 --seconds 30
// People arrive during the first --warmup seconds, which are not counted. --think is the pause between two actions in ms.
// Each person syncs, logs food, opens the profile, and now and then signs in on a new phone and fetches the whole diary.
import http from 'node:http'; import https from 'node:https'; import fs from 'node:fs'; import { parseArgs } from 'node:util';
const { values: o } = parseArgs({ options: { url: { type: 'string', default: 'http://localhost:8080' }, sessions: { type: 'string', default: 'sessions.json' }, people: { type: 'string', default: '100' }, seconds: { type: 'string', default: '20' }, warmup: { type: 'string', default: '3' }, think: { type: 'string', default: '0' }, json: { type: 'boolean' }, each: { type: 'boolean' } } });
const base = new URL(o.url), lib = base.protocol === 'https:' ? https : http, agent = new lib.Agent({ keepAlive: true, maxSockets: +o.people, scheduling: 'fifo' }), { tokens, days } = JSON.parse(fs.readFileSync(o.sessions)), today = new Date().toISOString().slice(0, 10);
const MIX = [['sync', 62], ['log food', 24], ['profile', 8], ['full diary', 6]], all = [], by = {}, codes = {}, perSecond = []; const t0 = Date.now() + +o.warmup * 1000, end = t0 + +o.seconds * 1000;
const call = (who, method, path, body) => new Promise(ok => {
  const t = process.hrtime.bigint(), fin = (status, text = '') => { const ms = Number(process.hrtime.bigint() - t) / 1e6; if (Date.now() < t0) return ok({ status, ms, text }); codes[status] = (codes[status] || 0) + 1; const s = Math.floor((Date.now() - t0) / 1000); (perSecond[s] ||= { n: 0, bad: 0, ms: [] }).n++; perSecond[s].ms.push(ms); if (!(status < 400)) perSecond[s].bad++; ok({ status, ms, text }); };
  const r = lib.request({ agent, hostname: base.hostname, port: base.port, method, path, timeout: 15000, headers: { cookie: `azi_sid=${who.token}`, 'x-requested-with': 'iron-azi', 'x-forwarded-for': who.ip, ...(body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } : {}) } }, res => { let b = ''; res.setEncoding('utf8'); res.on('data', d => { b += d; }); res.on('end', () => fin(res.statusCode, b)); res.on('error', () => fin('broken')); });
  r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', e => fin(e.code || e.message)); r.end(body);
});
async function person(i) {
  const who = { token: tokens[i % tokens.length], ip: `198.18.${(i >> 8) & 255}.${i & 255}` }; let rev = days, k = 0; await new Promise(f => setTimeout(f, Math.random() * +o.warmup * 1000));
  while (Date.now() < end) {
    let x = Math.random() * 100, what; for (const [w, p] of MIX) { what = w; if ((x -= p) < 0) break; } let r;
    if (what === 'sync') r = await call(who, 'GET', `/api/days?since=${rev}&min=${rev}`); else if (what === 'profile') r = await call(who, 'GET', '/api/me'); else if (what === 'full diary') r = await call(who, 'GET', '/api/days?since=0');
    else { const id = `t${i % 40}_${k++ % 12}`; r = await call(who, 'PATCH', `/api/days/${today}`, JSON.stringify({ limit: 1900, meals: { [id]: { id, at: Date.now(), slot: 'l', name: 'Koobideh kebab', food: 'koobideh', qty: 1, unit: 'skewer', g: 90, kcal: 270, p: 18, c: 2, f: 21 } } })); if (r.status === 200) rev = Math.max(rev, JSON.parse(r.text).rev); }
    if (Date.now() >= t0) { all.push(r.ms); (by[what] ||= []).push(r.ms); } if (+o.think) await new Promise(f => setTimeout(f, +o.think * (.5 + Math.random())));
  }
}
await Promise.all(Array.from({ length: +o.people }, (_, i) => person(i))); agent.destroy();
const pick = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; }, f = v => v.toFixed(v < 10 ? 1 : 0), secs = (Date.now() - t0) / 1000, bad = Object.entries(codes).filter(([c]) => !(+c < 400)).reduce((a, [, n]) => a + n, 0);
const out = { people: +o.people, seconds: +secs.toFixed(1), requests: all.length, perSecond: Math.round(all.length / secs), p50: +f(pick(all, .5)), p95: +f(pick(all, .95)), p99: +f(pick(all, .99)), failed: bad, answers: codes };
if (o.each) out.timeline = perSecond.map(s => s && [s.n, s.bad, +f(pick(s.ms, .95))]);
if (o.json) console.log(JSON.stringify(out)); else { console.log(`${out.requests} requests in ${out.seconds} s: ${out.perSecond} a second, ${bad} failed`); console.table(Object.fromEntries([['all', all], ...Object.entries(by)].map(([w, a]) => [w, { requests: a.length, 'half under (ms)': f(pick(a, .5)), '95% under (ms)': f(pick(a, .95)), '99% under (ms)': f(pick(a, .99)) }]))); if (bad) console.log('answers', codes); }
