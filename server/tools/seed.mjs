// Fills a test database with people and diaries, and writes their sign-in sessions to a file for loadtest.mjs.
//   DATABASE_URL=… node tools/seed.mjs --users 2000 --days 60 --out sessions.json
//   DATABASE_URL=… node tools/seed.mjs --clean              removes them again
import pg from 'pg'; import fs from 'node:fs'; import { randomBytes, createHash } from 'node:crypto'; import { parseArgs } from 'node:util';
const { values: o } = parseArgs({ options: { users: { type: 'string', default: '1000' }, days: { type: 'string', default: '60' }, out: { type: 'string', default: 'sessions.json' }, clean: { type: 'boolean' } } });
const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
await c.query("DELETE FROM users WHERE name_key LIKE 'loadtest-%'"); if (o.clean) { await c.end(); process.exit(0); }
const n = +o.users, days = +o.days, t = Date.now();
await c.query(`INSERT INTO users (username, name_key, profile, rev) SELECT 'loadtest-' || i, 'loadtest-' || i, '{"name":"Test","sex":"f","born":1980,"cm":165,"kg":75,"level":"light","pace":"mid","goal":"lose","care":false,"color":0,"cal":"g","week":1}', $2 FROM generate_series(1, $1::int) i`, [n, days]);
await c.query(`INSERT INTO days (user_id, day, doc, rev)
  SELECT u.id, current_date - d, jsonb_build_object('date', (current_date - d)::text, 'limit', 1900, 'meals', (SELECT jsonb_object_agg('m' || k, jsonb_build_object('id', 'm' || k, 'at', 1700000000000 + k, 'slot', (ARRAY['b','l','s','d'])[1 + k % 4], 'name', 'Ghormeh sabzi stew', 'food', 'ghormeh', 'qty', 1, 'unit', 'serving', 'g', 260, 'kcal', 200 + (d * 37 + k * 91) % 400, 'p', 21, 'c', 14, 'f', 20)) FROM generate_series(1, 5) k)), $1::int - d
  FROM users u, generate_series(0, $1::int - 1) d WHERE u.name_key LIKE 'loadtest-%'`, [days]);
const ids = (await c.query("SELECT id FROM users WHERE name_key LIKE 'loadtest-%' ORDER BY name_key")).rows, tokens = ids.map(() => randomBytes(32).toString('base64url'));
await c.query("INSERT INTO sessions (token_hash, user_id, expires_at) SELECT h, u, now() + interval '7 days' FROM unnest($1::bytea[], $2::uuid[]) AS x(h, u)", [tokens.map(k => createHash('sha256').update(k).digest()), ids.map(r => r.id)]);
await c.query('ANALYZE users, days, sessions'); await c.end(); fs.writeFileSync(o.out, JSON.stringify({ days, tokens }), { mode: 0o600 }); console.log(`${n} people with ${days} days each in ${((Date.now() - t) / 1000).toFixed(1)} s`);
