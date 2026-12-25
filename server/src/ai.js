// Photo and text estimates. Photos go through a queue, so a rush makes people wait a little instead of slowing everything else.
import { createHash, randomUUID } from 'node:crypto';
import { soft } from './redis.js';
import { fail } from './errors.js';
import { imageType } from './photos.js';
import { enqueue, status, depth } from './queue.js';

export function aiRoutes(app, { cfg, redis, limit, photos, estimate, signedIn }) {
  const guard = { onRequest: signedIn }, DAY = 86400000, need = () => { if (!estimate) throw fail(503, 'not_configured'); }; let texts = 0;
  const spend = async uid => { const d = new Date().toISOString().slice(0, 10); if (await limit(`ai:${d}:${uid}`, cfg.ai.perUserDaily, DAY) || await limit(`ai:${d}`, cfg.ai.totalDaily, DAY)) throw fail(429, 'rate_limited'); };
  app.post('/api/ai/photo', guard, async (req, reply) => {
    need(); if (!req.isMultipart()) throw fail(415, 'image_rejected'); let hint = '', bytes = null;
    for await (const part of req.parts({ limits: { files: 1, fields: 2, fieldSize: 2000, fileSize: cfg.ai.photoMax } })) { if (part.type === 'file') { bytes = await part.toBuffer(); } else if (part.fieldname === 'hint') hint = String(part.value).slice(0, 300); }
    const type = bytes && imageType(bytes); if (!type) throw fail(415, 'image_rejected');
    if (await depth(redis) >= cfg.ai.queueMax) { reply.header('retry-after', 30); throw fail(503, 'rate_limited'); } await spend(req.uid);
    const key = randomUUID(); await photos.put(key, bytes, type); reply.code(202); return { job: await enqueue(redis, { uid: req.uid, key, type, hint }) };
  });
  app.get('/api/ai/jobs/:id', guard, async req => { const j = /^[0-9a-f-]{36}$/.test(req.params.id) && await status(redis, req.params.id, req.uid); if (!j) throw fail(404, 'not_found'); return j; });
  app.post('/api/ai/text', { ...guard, schema: { body: { type: 'object', required: ['text'], additionalProperties: false, properties: { text: { type: 'string', minLength: 1, maxLength: 1000 } } } } }, async (req, reply) => {
    need(); const text = req.body.text.replace(/\s+/g, ' ').trim(), key = `est:${createHash('sha256').update(text).digest('base64url')}`, hit = await soft(redis.get(key)); if (hit) return JSON.parse(hit); // many people eat the same things
    if (texts >= 20) { reply.header('retry-after', 5); throw fail(503, 'rate_limited'); } await spend(req.uid);
    texts++; try { const r = await estimate.text(text); if (r.items.length) await soft(redis.set(key, JSON.stringify(r), 'EX', 7 * 86400)); return r; } catch (e) { req.log.warn({ err: e.message }, 'text estimate failed'); throw fail(502, e.code || 'upstream_error'); } finally { texts--; }
  });
}
