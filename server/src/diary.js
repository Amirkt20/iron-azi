// Profile, days and own foods. Every statement names the person, so it stays inside one partition.
import { fail } from './errors.js';
const amount = (max, min = 0) => ({ type: ['number', 'null'], minimum: min, maximum: max }), text = n => ({ type: ['string', 'null'], maxLength: n }), ID = '^[a-zA-Z0-9_-]{1,40}$';
const entry = { type: ['object', 'null'], additionalProperties: false, properties: { id: { type: 'string', pattern: ID }, at: amount(4e12), slot: text(2), name: text(120), food: text(40), act: text(40), src: text(8), unit: text(40), qty: amount(9999), g: amount(20000), kcal: amount(20000), p: amount(2000), c: amount(2000), f: amount(2000), min: amount(1440), km: amount(500), steps: amount(200000) } };
const entries = { type: 'object', maxProperties: 80, propertyNames: { pattern: ID }, additionalProperties: entry };
const PATCH = { type: 'object', additionalProperties: false, minProperties: 1, properties: { date: { type: 'string', maxLength: 10 }, limit: amount(12000, 300), w: amount(400, 20), closed: { type: ['boolean', 'null'] }, meals: entries, acts: entries } };
const one = (...v) => ({ enum: v });
const word = { type: 'string', pattern: '^[a-z]{1,12}$' }, whole = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
const COACH = { type: 'object', additionalProperties: false, properties: { name: { type: 'string', maxLength: 16 }, sex: one('f', 'm'), age: whole(0, 2), build: whole(-1, 1), skin: whole(0, 20), wraps: { type: 'boolean' }, ...Object.fromEntries(['eyes', 'hair', 'hairC', 'beard', 'glasses', 'frame', 'lens', 'wear', 'wearC', 'top', 'topC', 'bottom', 'bottomC', 'shoes', 'ink', 'ears'].map(k => [k, word])) } }; // the browser knows the choices; the server only keeps the shape small and plain
const DAY = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, KG = { type: 'number', minimum: 15, maximum: 400 };
const AIM = { type: 'object', required: ['kg', 'by', 'from', 'since'], additionalProperties: false, properties: { kg: KG, by: DAY, from: KG, since: DAY, kg0: KG, day0: DAY } }; // a goal weight, its date, and where it was planned from
const PROFILE = { type: 'object', required: ['name', 'sex', 'born', 'cm', 'kg', 'level'], additionalProperties: false, properties: { id: text(40), type: text(10), name: { type: 'string', minLength: 1, maxLength: 40, pattern: '\\S' }, sex: one('f', 'm'), born: { type: 'integer', minimum: 1900, maximum: 2200 }, cm: { type: 'number', minimum: 80, maximum: 250 }, kg: { type: 'number', minimum: 15, maximum: 400 }, level: one('sit', 'light', 'stand', 'heavy'), pace: one('soft', 'mid', 'fast'), goal: one('lose', 'keep'), care: { type: 'boolean' }, color: { type: 'integer', minimum: 0, maximum: 99 }, cal: one('j', 'g'), week: one(1, 0, 6), made: amount(4e12), lock: {}, coach: COACH, aim: AIM } };
const FOOD = { type: 'object', required: ['id', 'name', 'k', 's'], additionalProperties: false, properties: { id: { type: 'string', pattern: ID }, name: { type: 'string', minLength: 1, maxLength: 80 }, al: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 60 } }, cat: text(12), k: { type: 'number', minimum: 0, maximum: 20000 }, p: amount(2000), c: amount(2000), f: amount(2000), s: { type: 'array', minItems: 1, maxItems: 8, items: { type: 'array', minItems: 2, maxItems: 2 } }, src: text(8) } };

export function diary(app, { db, limit, signedIn, me, endAll, clear }) {
  const guard = { onRequest: signedIn }, steady = async (req, reply) => { const s = await limit(`write:${req.uid}`, 240, 60000); if (s) { reply.header('retry-after', s); throw fail(429, 'slow_down'); } }, write = { onRequest: [signedIn, steady] };
  app.get('/api/me', guard, req => me(req.uid));
  app.put('/api/profile', { ...write, schema: { body: PROFILE } }, async req => { const { id, type, lock, ...p } = req.body; await db.q('UPDATE users SET profile = $2 WHERE id = $1', [req.uid, p]); return me(req.uid); });
  app.delete('/api/me', write, async (req, reply) => { await endAll(req.uid); await db.q('DELETE FROM users WHERE id = $1', [req.uid]); clear(reply); return { ok: true }; });

  /* since = the last change this device has; min = the newest change it made itself. A replica that has not caught up with "min"
     is skipped, so people always see their own entries at once. PostgreSQL builds the JSON, so the server only passes it on. */
  const READ = `SELECT u.rev, coalesce((SELECT jsonb_agg(d.doc ORDER BY d.day)::text FROM days d WHERE d.user_id = $1 AND d.rev > $2), '[]') AS days FROM users u WHERE u.id = $1`;
  app.get('/api/days', guard, async (req, reply) => {
    const n = k => { const v = Number(req.query[k] ?? 0); return Number.isSafeInteger(v) && v >= 0 ? v : 0; }, since = n('since'), min = Math.max(n('min'), since); let r = null;
    if (db.replica) { r = await db.replica.query(READ, [req.uid, since]).then(x => x.rows[0], e => { req.log.warn({ err: e.message }, 'replica unavailable, reading from the primary'); return null; }); if (r && r.rev < min) r = null; }
    r ||= (await db.q(READ, [req.uid, since])).rows[0]; if (!r) throw fail(401, 'signed_out');
    return reply.type('application/json; charset=utf-8').send(`{"rev":${r.rev},"days":${r.days}}`);
  });
  app.patch('/api/days/:date', { ...write, schema: { body: PATCH } }, async req => {
    const { date } = req.params, t = Date.parse(`${date}T00:00:00Z`); if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(t > Date.UTC(2000, 0, 1) && t < Date.now() + 2 * 86400000) || new Date(t).toISOString().slice(0, 10) !== date) throw fail(400, 'bad_date');
    const r = await db.q(`WITH u AS (UPDATE users SET rev = rev + 1 WHERE id = $1 RETURNING rev)
      INSERT INTO days AS d (user_id, day, doc, rev) SELECT $1, $2::date, merge_patch('{}', $3::jsonb), u.rev FROM u
      ON CONFLICT (user_id, day) DO UPDATE SET doc = merge_patch(d.doc, $3::jsonb), rev = excluded.rev RETURNING d.rev`, [req.uid, date, JSON.stringify({ ...req.body, date })]);
    if (!r.rowCount) throw fail(401, 'signed_out'); return { rev: r.rows[0].rev };
  });
  app.get('/api/foods/mine', guard, async req => ({ foods: (await db.q('SELECT doc FROM foods WHERE user_id = $1 ORDER BY id LIMIT 500', [req.uid])).rows.map(r => r.doc) }));
  app.post('/api/foods/mine', { ...write, schema: { body: FOOD } }, async req => {
    const r = await db.q('INSERT INTO foods (user_id, id, doc) SELECT $1, $2, $3 WHERE (SELECT count(*) FROM foods WHERE user_id = $1) < 500 ON CONFLICT (user_id, id) DO UPDATE SET doc = excluded.doc', [req.uid, req.body.id, req.body]); if (!r.rowCount) throw fail(409, 'quota_exceeded'); return { ok: true };
  });
}
