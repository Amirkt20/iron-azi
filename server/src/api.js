import { hostname } from 'node:os'; import pino from 'pino';
import { loadConfig } from './config.js'; import { openDb } from './db.js'; import { openRedis } from './redis.js'; import { photoStore } from './photos.js'; import { estimator } from './estimate.js'; import { metrics as makeMetrics } from './metrics.js'; import { opsServer } from './ops.js'; import { depth } from './queue.js'; import { buildApp } from './app.js';

const cfg = loadConfig(), log = pino({ level: cfg.logLevel, base: { role: 'api', host: hostname() }, redact: ['req.headers.cookie', 'req.headers.authorization'] });
const db = openDb(cfg, log), redis = openRedis(cfg.redisUrl, log), metrics = makeMetrics('api'); let leaving = false;
metrics.gauge('db_connections', 'Open connections to the primary', () => db.primary.totalCount); metrics.gauge('db_waiting', 'Requests waiting for a connection', () => db.primary.waitingCount);
metrics.gauge('photo_queue_length', 'Photos waiting or being worked on', () => depth(redis).catch(() => -1));
const app = await buildApp({ cfg, db, redis, photos: photoStore(cfg, redis), estimate: estimator(cfg), metrics, log });
// Ready means: can reach the database. Redis may be away; the app then runs without its cache.
const ops = opsServer({ port: cfg.opsPort, host: cfg.host, metrics, ready: async () => { if (leaving) return 'leaving'; try { await db.q('SELECT 1'); return null; } catch { return 'database unreachable'; } } });
await app.listen({ port: cfg.port, host: cfg.host });

for (const s of ['SIGTERM', 'SIGINT']) process.once(s, async () => {
  leaving = true; log.info('leaving'); setTimeout(() => process.exit(1), cfg.drainMs + 25000).unref();
  await new Promise(r => setTimeout(r, cfg.drainMs)); // the load balancer notices "not ready" and sends new requests elsewhere
  await app.close(); await Promise.allSettled([db.close(), redis.quit(), ops.close()]); process.exit(0);
});
