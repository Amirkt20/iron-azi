// The API. It keeps nothing about people in memory, so any copy can answer any request.
import Fastify, { LogController } from 'fastify'; import cookie from '@fastify/cookie'; import multipart from '@fastify/multipart';
import { limiter } from './limits.js'; import { auth } from './auth.js'; import { diary } from './diary.js'; import { aiRoutes } from './ai.js'; import { web } from './web.js';

export async function buildApp({ cfg, db, redis, photos, estimate, metrics, log }) {
  const app = Fastify({
    loggerInstance: log, trustProxy: cfg.trustProxy, bodyLimit: 64 * 1024, logController: new LogController({ disableRequestLogging: true }), requestTimeout: 30000, keepAliveTimeout: 72000, // longer than the load balancer keeps connections, so it never writes to a closing one
    requestIdHeader: 'x-request-id', routerOptions: { maxParamLength: 60 }, ajv: { customOptions: { coerceTypes: false, removeAdditional: false, useDefaults: false } },
  });
  // Under too much load, answering some people quickly beats answering everyone too late. The app keeps the entry and tries again.
  let atOnce = 0; metrics.gauge('http_requests_in_flight', 'Requests being answered right now', () => atOnce);
  app.addHook('onRequest', async (req, reply) => { atOnce++; reply.raw.once('close', () => { atOnce--; }); if (atOnce > cfg.maxAtOnce) { req.shed = true; reply.header('retry-after', 2); throw Object.assign(new Error('busy'), { statusCode: 503, code: 'busy', expected: true }); } });
  await app.register(cookie); await app.register(multipart);
  // Other sites cannot send this header, or JSON, without permission that this API never gives.
  app.addHook('onRequest', async req => { if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers['x-requested-with'] !== 'iron-azi') throw Object.assign(new Error('missing header'), { statusCode: 403, code: 'forbidden', expected: true }); });
  app.addHook('onSend', async (req, reply) => { if (req.url.startsWith('/api/')) reply.header('cache-control', 'no-store'); reply.header('x-content-type-options', 'nosniff'); });
  app.addHook('onResponse', async (req, reply) => { metrics.http.observe({ method: req.method, route: req.routeOptions.url || 'none', status: reply.statusCode }, reply.elapsedTime / 1000); if (reply.statusCode >= 500 && !req.shed) req.log.error({ route: req.routeOptions.url, status: reply.statusCode, ms: Math.round(reply.elapsedTime) }, 'request failed'); });
  app.setErrorHandler((e, req, reply) => {
    if (e.expected) return reply.code(e.statusCode).send({ error: e.code });
    if (e.code === '23514' || e.statusCode === 413) return reply.code(413).send({ error: e.code === 'FST_REQ_FILE_TOO_LARGE' ? 'image_rejected' : 'quota_exceeded' });
    if (e.validation || (e.statusCode >= 400 && e.statusCode < 500)) return reply.code(e.statusCode || 400).send({ error: 'invalid_argument' });
    req.log.error({ err: e.message, code: e.code, route: req.routeOptions.url }, 'unexpected error'); return reply.code(503).send({ error: 'server' });
  });
  const limit = limiter(redis), who = auth(app, { cfg, db, redis, limit });
  diary(app, { db, limit, ...who }); aiRoutes(app, { cfg, redis, limit, photos, estimate, ...who });
  app.setNotFoundHandler((req, reply) => reply.code(404).send({ error: 'not_found' }));
  if (cfg.serveWeb) await web(app);
  return app;
}
