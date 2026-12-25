// Redis holds only what may be lost: cached sessions, counters, and the photo queue.
import { Redis } from 'ioredis';
export function openRedis(url, log, { blocking = false } = {}) {
  const r = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: blocking ? null : 1, enableOfflineQueue: blocking, connectTimeout: 3000, ...(blocking ? {} : { commandTimeout: 1500 }), retryStrategy: n => Math.min(200 * 2 ** n, 5000) });
  let told = 0; r.on('error', e => { if (Date.now() - told > 10000) { told = Date.now(); log.warn({ err: e.message }, 'redis unavailable'); } });
  return r;
}
/** Runs a cache step; the app goes on without it when Redis is away. */
export const soft = async (p, fallback = null) => { try { return await p; } catch { return fallback; } };
