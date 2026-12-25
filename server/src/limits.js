// Counters shared by all servers. If Redis is away, each server counts for itself, so guessing passwords stays slow.
const LUA = `local n = redis.call('INCRBY', KEYS[1], ARGV[2]) if n == tonumber(ARGV[2]) then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end return {n, redis.call('PTTL', KEYS[1])}`;
export function limiter(redis) {
  const own = new Map(); setInterval(() => { const t = Date.now(); for (const [k, v] of own) if (v.end < t) own.delete(k); }, 60000).unref();
  const local = (key, ms, by) => { const t = Date.now(); let v = own.get(key); if (!v || v.end < t) own.set(key, v = { n: 0, end: t + ms }); v.n += by; return [v.n, v.end - t]; };
  /** Counts one use of `key`; returns the seconds to wait when it is over `max` per `ms`, otherwise 0. */
  return async (key, max, ms, by = 1) => { let r; try { r = await redis.eval(LUA, 1, `lim:${key}`, ms, by); } catch { r = local(key, ms, by); } return r[0] > max ? Math.max(1, Math.ceil(r[1] / 1000)) : 0; };
}
