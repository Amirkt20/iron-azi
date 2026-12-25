// The photo queue: a Redis stream with one consumer group. Each job goes to one worker; if that worker dies, another takes it over.
import { randomUUID } from 'node:crypto';
import { later } from './estimate.js';
const STREAM = 'photos', GROUP = 'workers', TTL = 900, job = id => `job:${id}`;

export async function enqueue(redis, { uid, key, type, hint }) {
  const id = randomUUID(); const r = await redis.multi().hset(job(id), { uid, state: 'waiting' }).expire(job(id), TTL).xadd(STREAM, '*', 'id', id, 'key', key, 'type', type, 'hint', hint, 'try', 1).exec(); const bad = r.find(x => x[0]); if (bad) throw bad[0]; return id;
}
export async function status(redis, id, uid) { const j = await redis.hgetall(job(id)); if (!j.uid || j.uid !== uid) return null; return { state: j.state, ...(j.result ? { result: JSON.parse(j.result) } : {}), ...(j.error ? { error: j.error } : {}) }; }
export const depth = redis => redis.xlen(STREAM);

/** Works until stop() is called; then finishes what it holds and takes nothing new. */
export function consume({ redis, blocking, name, photos, estimate, cfg, log, seen = () => {} }) {
  let on = true, held = 0; const idle = [];
  const finish = async (entry, m, set) => { await redis.multi().hset(job(m.id), set).expire(job(m.id), TTL).xack(STREAM, GROUP, entry).xdel(STREAM, entry).exec(); await photos.del(m.key).catch(e => log.warn({ err: e.message }, 'photo not deleted, the bucket rule will remove it')); };
  async function work(entry, m, deliveries) {
    const t = Date.now(), beat = setInterval(() => redis.xclaim(STREAM, GROUP, name, 0, entry, 'JUSTID').catch(() => {}), cfg.ai.reclaimMs / 3); // "still on it": only a dead worker's job is taken over
    try {
      if (deliveries > cfg.ai.tries) throw Object.assign(new Error('given up after crashes'), { code: 'upstream_error' });
      await redis.hset(job(m.id), 'state', 'working'); const bytes = await photos.get(m.key); if (!bytes) throw Object.assign(new Error('photo expired'), { code: 'upstream_error' });
      const result = await estimate.photo(bytes, m.type, m.hint); await finish(entry, m, { state: 'done', result: JSON.stringify(result) }); seen('done', Date.now() - t);
    } catch (e) {
      if (e[later] && +m.try < cfg.ai.tries && on) { // put back at the end of the line after a pause
        await new Promise(r => setTimeout(r, 1000 * 2 ** m.try * (.5 + Math.random()))); await redis.multi().xadd(STREAM, '*', ...Object.entries({ ...m, try: +m.try + 1 }).flat()).xack(STREAM, GROUP, entry).xdel(STREAM, entry).exec(); return seen('retry', Date.now() - t);
      }
      log.warn({ err: e.message, job: m.id }, 'photo job failed'); await finish(entry, m, { state: 'failed', error: e.code && typeof e.code === 'string' && /^[a-z_]+$/.test(e.code) ? e.code : 'upstream_error' }); seen('failed', Date.now() - t);
    } finally { clearInterval(beat); }
  }
  const take = (entries, deliveries = 1) => { for (const [entry, f] of entries || []) { if (!f) continue; held++; const m = Object.fromEntries(Array.from({ length: f.length / 2 }, (_, i) => [f[2 * i], f[2 * i + 1]])); work(entry, m, deliveries).catch(e => log.error({ err: e.message }, 'job bookkeeping failed, another worker will retry it')).finally(() => { held--; idle.splice(0).forEach(r => r()); }); } };
  const room = async () => { while (on && held >= cfg.ai.concurrency) await new Promise(r => idle.push(r)); };
  async function loop() {
    let checked = 0; while (on) {
      try {
        await redis.xgroup('CREATE', STREAM, GROUP, '0', 'MKSTREAM').catch(e => { if (!/BUSYGROUP/.test(e.message)) throw e; });
        while (on) {
          await room(); if (!on) break;
          if (Date.now() - checked > cfg.ai.reclaimMs / 3) { checked = Date.now(); const old = await redis.xpending(STREAM, GROUP, 'IDLE', cfg.ai.reclaimMs, '-', '+', cfg.ai.concurrency - held); for (const [entry, , , n] of old) take(await redis.xclaim(STREAM, GROUP, name, cfg.ai.reclaimMs, entry), n + 1); await room(); if (!on) break; }
          const got = await blocking.xreadgroup('GROUP', GROUP, name, 'COUNT', cfg.ai.concurrency - held, 'BLOCK', 2000, 'STREAMS', STREAM, '>'); if (got) take(got[0][1]);
        }
      } catch (e) { if (on) { log.warn({ err: e.message }, 'queue unavailable, trying again'); await new Promise(r => setTimeout(r, 1000)); } }
    }
    while (held) await new Promise(r => idle.push(r));
  }
  const done = loop(); return { stop() { on = false; idle.splice(0).forEach(r => r()); return done; }, get held() { return held; } };
}
