import { hostname } from 'node:os'; import pino from 'pino';
import { loadConfig } from './config.js'; import { openRedis } from './redis.js'; import { photoStore } from './photos.js'; import { estimator } from './estimate.js'; import { metrics as makeMetrics } from './metrics.js'; import { opsServer } from './ops.js'; import { consume, depth } from './queue.js';

const cfg = loadConfig(), log = pino({ level: cfg.logLevel, base: { role: 'worker', host: hostname() } }), estimate = estimator(cfg), metrics = makeMetrics('worker');
if (!estimate) { log.error('ANTHROPIC_API_KEY is not set; the worker has nothing to do'); process.exit(1); }
const redis = openRedis(cfg.redisUrl, log, { blocking: true }), blocking = openRedis(cfg.redisUrl, log, { blocking: true });
metrics.gauge('photo_queue_length', 'Photos waiting or being worked on', () => depth(redis).catch(() => -1));
const jobs = consume({ redis, blocking, name: `${hostname()}-${process.pid}`, photos: photoStore(cfg, redis), estimate, cfg, log, seen: (result, ms) => metrics.jobs.observe({ result }, ms / 1000) });
const ops = opsServer({ port: cfg.opsPort, host: cfg.host, metrics, ready: async () => (redis.status === 'ready' ? null : 'redis unreachable') }); log.info({ concurrency: cfg.ai.concurrency, model: cfg.claude.model }, 'worker started');
for (const s of ['SIGTERM', 'SIGINT']) process.once(s, async () => { log.info('finishing the photos in hand'); setTimeout(() => process.exit(1), 85000).unref(); await jobs.stop(); redis.disconnect(); blocking.disconnect(); await ops.close(); process.exit(0); });
