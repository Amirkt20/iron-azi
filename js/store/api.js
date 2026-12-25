// Talks to the self-hosted server. Each account is one person, with a name and password or a Google sign-in.
import { merge } from './local.js';
export class ApiError extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const wait = ms => new Promise(r => setTimeout(r, ms));

export function apiStore(root) {
  let me = null;
  const call = async (path, o = {}, again = true) => {
    const form = o.body instanceof FormData, method = o.method || 'GET'; let r;
    try { r = await fetch(root + path, { credentials: 'same-origin', method, signal: o.signal, headers: { 'x-requested-with': 'iron-azi', ...(o.body && !form ? { 'content-type': 'application/json' } : {}) }, body: o.body ? (form ? o.body : JSON.stringify(o.body)) : undefined }); } catch (e) {
      if (o.signal?.aborted) throw { code: 'cancelled' }; if (!again || method === 'POST') throw e; await wait(900); return call(path, o, false); // reading, and saving the same entry twice, are safe to repeat
    }
    if (r.status === 503 && again && method !== 'POST') { await wait(700); return call(path, o, false); }
    const j = r.status === 204 ? null : await r.json().catch(() => null); if (r.ok) return j;
    if (r.status === 401 && me && j?.error === 'signed_out') location.reload(); throw new ApiError(r.status, j?.error || 'server');
  };
  /* The diary is kept on this device too, so it opens at once and works without a connection.
     Days are synced by change number: ask only for what changed after "have"; "mine" is the newest change this device made.
     Entries made offline wait in "out". Sending one twice does no harm: every entry has its own id and the server merges. */
  const KEY = 'iron-azi-kept'; let days = new Map(), have = 0, mine = 0, out = [], flying = 0, cb = null, sending = null;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, drop = () => { days = new Map(); have = mine = 0; out = []; try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } };
  const keep = () => { const put = o => localStorage.setItem(KEY, JSON.stringify({ me, out, mine, ...o })); try { put({ have, days: [...days] }); } catch { try { put({ have: 0, days: [...days].sort().slice(-120) }); } catch { /* storage full or blocked: works online only */ } } };
  const offline = e => e instanceof TypeError || e?.status === 503 || e?.status === 502, show = (fresh = true) => cb?.(new Map(days), { fromCache: !fresh });
  const send = () => (sending ||= (async () => { try { while (out.length) { const { date, patch } = out[0]; try { mine = Math.max(mine, (await call(`/days/${date}`, { method: 'PATCH', body: patch })).rev); } catch (e) { if (offline(e) || e.status === 429) return false; have = 0; } out.shift(); keep(); api.onwait?.(out.length); } return true; } finally { sending = null; } })());
  const pull = async () => {
    if (out.length && !(await send())) return; const j = await call(`/days?since=${have}&min=${mine}`); if (flying || out.length) return; // an entry is on its way; the next round brings the result
    if (j.rev < have) { have = mine = 0; days = new Map(); return pull(); } // the server went back to a backup
    const news = j.days.length || !have; j.days.forEach(d => days.set(d.date, d)); have = j.rev; if (news) { keep(); show(); }
  };
  const api = {
    kind: 'api', onwait: null, get waiting() { return out.length; },
    async session() {
      const old = load(); try { me = await call('/me'); if (old && old.me?.user.id !== me.user.id) drop(); return me; } catch (e) { if (e.status === 401) { return null; } if (offline(e) && old?.me?.profile) return (me = old.me); throw e; }
    },
    options: () => call('/auth/options'),
    register: b => call('/auth/register', { method: 'POST', body: b }), login: b => call('/auth/login', { method: 'POST', body: b }), async logout() { await send(); await call('/auth/logout', { method: 'POST' }); drop(); }, googleUrl: root + '/auth/google',
    async people() { return me?.profile ? [{ ...me.profile, id: 'me' }] : []; },
    async savePerson({ id, type, lock, ...p }) { me = await call('/profile', { method: 'PUT', body: p }); keep(); }, async removePerson() { await call('/me', { method: 'DELETE' }); drop(); },
    watchDays(id, f, fail) {
      cb = f; const old = load(); if (old?.me?.user.id === me.user.id) { days = new Map(old.days); ({ have, mine, out } = { have: 0, mine: 0, out: [], ...old }); if (days.size) queueMicrotask(() => show(false)); }
      pull().catch(e => { if (!days.size && !old?.have) fail(e); }); const round = () => !document.hidden && pull().catch(() => {}), timer = setInterval(round, 60000); document.addEventListener('visibilitychange', round); addEventListener('online', round);
      return () => { cb = null; clearInterval(timer); document.removeEventListener('visibilitychange', round); removeEventListener('online', round); };
    },
    async patchDay(id, date, patch) {
      const before = days.get(date); days.set(date, merge(before, { date, ...patch })); flying++;
      try { if (out.length) throw new TypeError('keep the order'); mine = Math.max(mine, (await call(`/days/${date}`, { method: 'PATCH', body: patch })).rev); } catch (e) {
        if (!offline(e)) { before ? days.set(date, before) : days.delete(date); have = 0; throw e; } out.push({ date, patch }); api.onwait?.(out.length); if (navigator.onLine) setTimeout(() => pull().catch(() => {}), 3000);
      } finally { flying--; keep(); }
    },
    async foods() { return (await call('/foods/mine')).foods; }, saveFood: (id, f) => call('/foods/mine', { method: 'POST', body: f }),
    ai: {
      async open() { return me?.ai !== false; },
      async photo(blob, hint, signal) { // queued on the server: upload, then wait for a worker's answer
        const f = new FormData(); f.append('hint', hint || ''); f.append('photo', blob, 'meal.jpg'); const { job } = await call('/ai/photo', { method: 'POST', body: f, signal });
        for (let i = 0; i < 90; i++) { await wait(i < 5 ? 700 : 1500); const j = await call(`/ai/jobs/${job}`, { signal }); if (j.state === 'done') return j.result; if (j.state === 'failed') throw { code: j.error || 'upstream_error' }; } throw { code: 'upstream_error' };
      },
      text: (text, signal) => call('/ai/text', { method: 'POST', body: { text }, signal }),
    },
  };
  return api;
}
