// Accounts, sessions and Google sign-in.
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { soft } from './redis.js';
import { hashPassword, checkPassword, cleanName, nameKey, nameOk, passwordOk } from './passwords.js';
import { fail } from './errors.js';
const sha = s => createHash('sha256').update(s).digest(), b64 = n => randomBytes(n).toString('base64url');
const COOKIE = 'azi_sid', G = 'azi_google', DAY = 86400000;

export function auth(app, { cfg, db, redis, limit }) {
  const cookie = { path: '/', httpOnly: true, secure: cfg.cookieSecure, sameSite: 'lax' }, life = cfg.sessionDays * DAY;
  // Sessions live in PostgreSQL; Redis only remembers the answer for ten minutes.
  async function open(reply, uid) {
    const token = b64(32); await db.q('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + $3 * interval \'1 ms\')', [sha(token), uid, life]);
    reply.setCookie(COOKIE, token, { ...cookie, maxAge: life / 1000 });
  }
  async function who(req) {
    const token = req.cookies[COOKIE]; if (!token || token.length > 100) return null; const h = sha(token), key = `sess:${h.toString('base64url')}`, hit = await soft(redis.get(key)); if (hit) return hit;
    const r = (await db.q('SELECT user_id, expires_at FROM sessions WHERE token_hash = $1 AND expires_at > now()', [h])).rows[0]; if (!r) return null;
    if (r.expires_at - Date.now() < life / 2) await db.q('UPDATE sessions SET expires_at = now() + $2 * interval \'1 ms\' WHERE token_hash = $1', [h, life]);
    await soft(redis.set(key, r.user_id, 'EX', 600)); return r.user_id;
  }
  const forget = async rows => { const keys = rows.map(r => `sess:${r.token_hash.toString('base64url')}`); if (keys.length) await soft(redis.del(...keys)); };
  app.decorateRequest('uid', null);
  const signedIn = async req => { req.uid = await who(req); if (!req.uid) throw fail(401, 'signed_out'); };
  const me = async uid => { const r = (await db.q('SELECT username, profile, pass_hash IS NOT NULL AS has_password FROM users WHERE id = $1', [uid])).rows[0]; if (!r) throw fail(401, 'signed_out'); return { user: { id: uid, name: r.username, password: r.has_password }, profile: r.profile, ai: !!cfg.claude.key }; };
  const creds = { schema: { body: { type: 'object', required: ['username', 'password'], additionalProperties: false, properties: { username: { type: 'string', maxLength: 100 }, password: { type: 'string', maxLength: 400 } } } } };
  const slow = (reply, s) => { reply.header('retry-after', s); throw fail(429, 'slow_down'); };

  app.get('/api/auth/options', async () => ({ google: !!(cfg.google.id && cfg.google.secret) }));
  app.post('/api/auth/register', creds, async (req, reply) => {
    const { username, password } = req.body, wait = await limit(`reg:${req.ip}`, 10, 3600000); if (wait) slow(reply, wait);
    if (!nameOk(username)) throw fail(400, 'bad_name'); if (!passwordOk(password, username)) throw fail(400, 'weak');
    const r = await db.q('INSERT INTO users (username, name_key, pass_hash) VALUES ($1, $2, $3) ON CONFLICT (name_key) DO NOTHING RETURNING id', [cleanName(username), nameKey(username), await hashPassword(password)]);
    if (!r.rowCount) throw fail(409, 'taken'); await open(reply, r.rows[0].id); reply.code(201); return me(r.rows[0].id);
  });
  app.post('/api/auth/login', creds, async (req, reply) => {
    const { username, password } = req.body, key = nameKey(username);
    // The strictest limit is per name and address together, so a stranger's guesses do not lock the real person out.
    const waits = await Promise.all([limit(`in:${sha(key).toString('base64url').slice(0, 16)}:${req.ip}`, 8, 900000), limit(`in:ip:${req.ip}`, 60, 900000), limit(`in:name:${sha(key).toString('base64url').slice(0, 16)}`, 60, 3600000)]), wait = Math.max(...waits); if (wait) slow(reply, wait);
    const u = (await db.q('SELECT id, pass_hash FROM users WHERE name_key = $1', [key])).rows[0];
    if (!(await checkPassword(password, u?.pass_hash))) throw fail(401, 'bad_login'); await open(reply, u.id); return me(u.id);
  });
  app.post('/api/auth/logout', async (req, reply) => {
    const t = req.cookies[COOKIE]; if (t) forget((await db.q('DELETE FROM sessions WHERE token_hash = $1 RETURNING token_hash', [sha(t)])).rows); reply.clearCookie(COOKIE, cookie); return { ok: true };
  });

  /* Google: authorization code flow with PKCE. What must survive the round trip sits in one short-lived cookie, so any server can finish it. */
  app.get('/api/auth/google', async (req, reply) => {
    if (!cfg.google.id) throw fail(404, 'not_configured'); const state = b64(16), nonce = b64(16), verifier = b64(32);
    reply.setCookie(G, JSON.stringify([state, nonce, verifier]), { ...cookie, path: '/api/auth/google', maxAge: 600 });
    return reply.redirect(`${cfg.google.authUrl}?${new URLSearchParams({ client_id: cfg.google.id, redirect_uri: `${cfg.publicUrl}/api/auth/google/callback`, response_type: 'code', scope: 'openid', state, nonce, code_challenge: sha(verifier).toString('base64url'), code_challenge_method: 'S256', prompt: 'select_account' })}`);
  });
  app.get('/api/auth/google/callback', async (req, reply) => {
    let kept; try { kept = JSON.parse(req.cookies[G]); } catch { kept = []; } reply.clearCookie(G, { ...cookie, path: '/api/auth/google' });
    const [state, nonce, verifier] = Array.isArray(kept) ? kept : [], { code, state: got } = req.query; if (typeof code !== 'string' || !state || got !== state) return reply.redirect('/?signin=failed');
    try {
      const r = await fetch(cfg.google.tokenUrl, { method: 'POST', signal: AbortSignal.timeout(8000), body: new URLSearchParams({ code, client_id: cfg.google.id, client_secret: cfg.google.secret, redirect_uri: `${cfg.publicUrl}/api/auth/google/callback`, grant_type: 'authorization_code', code_verifier: verifier }) }); if (!r.ok) throw new Error(`token endpoint answered ${r.status}`);
      // The ID token comes straight from Google over TLS, so OpenID Connect Core 3.1.3.7 allows checking its claims without its signature.
      const c = JSON.parse(Buffer.from((await r.json()).id_token.split('.')[1], 'base64url')), now = Date.now() / 1000;
      if (!cfg.google.issuers.includes(c.iss) || c.aud !== cfg.google.id || !(c.exp > now - 60) || c.nonce !== nonce || !c.sub) throw new Error('unexpected ID token');
      await open(reply, await googleUser(String(c.sub)));
    } catch (e) { req.log.warn({ err: e.message }, 'google sign-in failed'); return reply.redirect('/?signin=failed'); }
    return reply.redirect('/');
  });
  async function googleUser(sub) {
    const find = async () => (await db.q('SELECT user_id FROM identities WHERE provider = \'google\' AND subject = $1', [sub])).rows[0]?.user_id, old = await find(); if (old) return old;
    const id = randomUUID(); // one statement: the account and its Google link appear together, or a parallel first visit wins
    try { await db.q('WITH u AS (INSERT INTO users (id) VALUES ($1) RETURNING id) INSERT INTO identities (provider, subject, user_id) SELECT \'google\', $2, id FROM u', [id, sub]); return id; } catch (e) { if (e.code !== '23505') throw e; return find(); }
  }
  return { signedIn, me, forget, endAll: async uid => forget((await db.q('DELETE FROM sessions WHERE user_id = $1 RETURNING token_hash', [uid])).rows), clear: reply => reply.clearCookie(COOKIE, cookie) };
}
