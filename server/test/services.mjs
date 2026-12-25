// Real PostgreSQL and Redis for the tests: the ones named in TEST_DATABASE_URL / TEST_REDIS_URL, or private ones started from local programs.
import { spawn, execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import http from 'node:http';
const wait = ms => new Promise(r => setTimeout(r, ms));
export const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
export const until = async (fn, ms = 15000) => { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) { if (Date.now() - t > ms) throw e; } if (Date.now() - t > ms) throw new Error('timed out'); await wait(60); } };
const pgBin = () => { const base = '/usr/lib/postgresql'; if (process.env.PG_BIN) return process.env.PG_BIN; const v = fs.existsSync(base) && fs.readdirSync(base).sort((a, b) => b - a)[0]; return v ? `${base}/${v}/bin` : ''; };
const root = process.getuid?.() === 0, as = (cmd, args) => (root ? ['runuser', ['-u', 'postgres', '--', cmd, ...args]] : [cmd, args]); // PostgreSQL refuses to run as root
export const run = (cmd, args) => { const [c, a] = as(cmd, args); return execFileSync(c, a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString(); };

export async function postgres({ replica = false, settings = [] } = {}) {
  if (process.env.TEST_DATABASE_URL && !replica) return { url: process.env.TEST_DATABASE_URL, replicaUrl: '', stop() {} };
  const bin = pgBin(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aziz-pg-')); fs.chmodSync(dir, 0o777); const boot = [], stop = () => { boot.reverse().forEach(d => { try { run(path.join(bin, 'pg_ctl'), ['stop', '-D', d, '-m', 'immediate']); } catch { /* already stopped */ } }); fs.rmSync(dir, { recursive: true, force: true }); };
  const start = async (data, port) => { const [c, a] = as(path.join(bin, 'postgres'), ['-D', data, '-p', String(port), '-k', dir, '-c', 'listen_addresses=127.0.0.1', ...settings.flatMap(s => ['-c', s])]); const p = spawn(c, a, { stdio: ['ignore', 'ignore', fs.openSync(path.join(dir, `log-${port}`), 'a')] }); boot.push(data); await until(() => run(path.join(bin, 'pg_isready'), ['-h', '127.0.0.1', '-p', String(port)])); };
  const port = await freePort(), a = path.join(dir, 'a'); run(path.join(bin, 'initdb'), ['-D', a, '-U', 'aziz', '--auth=trust', '-E', 'UTF8', '--locale=C.UTF-8']); await start(a, port); run(path.join(bin, 'createdb'), ['-h', '127.0.0.1', '-p', String(port), '-U', 'aziz', 'aziz']);
  const url = `postgres://aziz@127.0.0.1:${port}/aziz`; if (!replica) return { url, replicaUrl: '', stop, dir, port };
  const port2 = await freePort(), b = path.join(dir, 'b'); run(path.join(bin, 'pg_basebackup'), ['-h', '127.0.0.1', '-p', String(port), '-U', 'aziz', '-D', b, '-R', '-X', 'stream', '-c', 'fast']); fs.chmodSync(dir, 0o777); await start(b, port2);
  return { url, replicaUrl: `postgres://aziz@127.0.0.1:${port2}/aziz`, stop, dir, port, port2 };
}
export async function redisServer() {
  if (process.env.TEST_REDIS_URL) return { url: process.env.TEST_REDIS_URL, stop() {} };
  const port = await freePort(), start = () => spawn(process.env.REDIS_BIN || 'redis-server', ['--port', String(port), '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no'], { stdio: 'ignore' }); let p = start(); await until(() => new Promise((ok, no) => { const s = net.connect(port, '127.0.0.1', () => { s.end(); ok(true); }).on('error', no); }));
  return { url: `redis://127.0.0.1:${port}`, stop: () => p.kill('SIGKILL'), async restart() { p = start(); await wait(300); }, port };
}
/** Stands in for api.anthropic.com: checks the request the way the real one would and answers with a fixed meal. */
export async function fakeClaude() {
  const seen = []; let mode = 'ok'; const s = http.createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c; const j = JSON.parse(b); seen.push({ url: req.url, key: req.headers['x-api-key'] || req.headers.authorization, version: req.headers['anthropic-version'], body: j }); const m = mode; const send = (code, o, h = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...h }); res.end(JSON.stringify(o)); };
    if (m === 'hang') return; if (m === 'busy') return send(429, { type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } }, { 'retry-after': '0' }); if (m === 'once') { mode = 'ok'; return send(529, { type: 'error', error: { type: 'overloaded_error', message: 'overloaded' } }, { 'x-should-retry': 'false' }); }
    const meal = { items: [{ name: 'Gheymeh stew', g: 240, kcal: 360, p: 20, c: 22, f: 21, sure: .8 }], note: 'Enjoy your meal!' }; await wait(s.delay || 0);
    send(200, { id: 'msg_1', type: 'message', role: 'assistant', model: j.model, content: [{ type: 'text', text: JSON.stringify(meal) }], stop_reason: m === 'refusal' ? 'refusal' : 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } });
  }); await new Promise(r => s.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${s.address().port}`, seen, set mode(v) { mode = v; }, set delay(v) { s.delay = v; }, stop: () => { s.closeAllConnections(); s.close(); } };
}
/** Starts one of the real programs (api.js, worker.js) as its own process, as in production. */
export async function program(file, env, { port, ops }) {
  const p = spawn(process.execPath, [new URL(`../src/${file}`, import.meta.url).pathname], { env: { PATH: process.env.PATH, NODE_ENV: 'test', LOG_LEVEL: process.env.LOG_LEVEL || 'warn', HOST: '127.0.0.1', PORT: String(port || 0), OPS_PORT: String(ops), ...env }, stdio: ['ignore', process.env.SHOW ? 'inherit' : 'pipe', 'inherit'] }); let out = ''; p.stdout?.on('data', d => { out += d; });
  const gone = new Promise(r => p.once('exit', c => r(c))); await until(async () => (await fetch(`http://127.0.0.1:${ops}/readyz`)).ok); return { p, url: `http://127.0.0.1:${port}`, ops: `http://127.0.0.1:${ops}`, log: () => out, gone, stop: () => { p.kill('SIGTERM'); return gone; } };
}
/** A person with a cookie jar. */
export function person(base) {
  let jar = {}; const ip = `203.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`; // everyone comes from an address of their own
  const go = async (method, path, body, { headers = {}, raw = false } = {}) => {
    const form = body instanceof FormData, r = await fetch((typeof base === 'function' ? base() : base) + path, { method, redirect: 'manual', headers: { 'x-requested-with': 'iron-azi', 'x-forwarded-for': ip, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? (form ? body : JSON.stringify(body)) : undefined });
    for (const c of r.headers.getSetCookie()) { const [kv, ...rest] = c.split('; '), [k, v] = [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)]; if (!v || rest.some(x => /^(Max-Age=0|Expires=Thu, 01 Jan 1970)/i.test(x))) delete jar[k]; else jar[k] = v; }
    return raw ? r : { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
  };
  return { get: (p, o) => go('GET', p, null, o), post: (p, b, o) => go('POST', p, b, o), put: (p, b, o) => go('PUT', p, b, o), patch: (p, b, o) => go('PATCH', p, b, o), del: (p, o) => go('DELETE', p, null, o), get jar() { return jar; }, set jar(v) { jar = { ...v }; } };
}
export { wait };
