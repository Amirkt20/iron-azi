// Storage inside a Claude artifact: every signed-in viewer has a private area nobody else can open.
//   data/users/<viewer>/p-<person>                     one document per family profile
//   data/users/<viewer>/p-<person>/days/<YYYY-MM-DD>   one document per day
//   data/users/<viewer>/p-<person>/foods/<id>          foods the person added
import { merge } from './local.js';
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms, null))]);
const use = n => within(window.claude.use(n).catch(() => null), 14000);

/** Claude itself: photo and text estimates, and file downloads. Works even when this viewer may not save here. */
export const extras = () => ({
  ai: {
    _s: undefined, images: true,
    async open() { if (this._s === undefined) { this._s = await use('sample'); const l = await this._s?.limits?.().catch(() => null); this.images = !!l?.images; } return !!this._s; },
    async ask(prompt, blobs, signal) { if (!(await this.open())) throw { code: 'not_granted' }; if (blobs?.length && !this.images) throw { code: 'images_unavailable' }; return this._s.json(prompt, { signal, cache: false, ...(blobs?.length ? { images: blobs } : {}) }); },
  },
  async download(name, text, type) { const d = await use('downloads'); if (!d) return false; await d.save({ filename: name, data: new Blob([text], { type }) }); return true; },
});

export async function claudeStore() {
  const [db, user] = await Promise.all([use('db'), use('user')]);
  const uid = user && await within(user.id().catch(() => null), 8000); if (!db || !uid) return null;
  if (await within(Promise.resolve(user.can?.('data.write')).catch(() => null), 5000) === false) return null; // view-only guest: keep the diary in this browser
  const base = `data/users/${uid}`, person = id => db.doc(`${base}/p-${id}`), days = id => person(id).collection('days'), known = new Map(), queue = new Map();
  const line = (key, fn) => { const p = (queue.get(key) || Promise.resolve()).catch(() => {}).then(fn); queue.set(key, p); return p; }; // one write at a time per document
  const again = async fn => { try { return await fn(); } catch (e) { if (e?.code !== 'unavailable') throw e; await new Promise(r => setTimeout(r, 500 + Math.random() * 900)); return fn(); } };
  const nulls = o => Object.values(o).some(v => v === null || (v && typeof v === 'object' && !Array.isArray(v) && nulls(v)));
  return {
    kind: 'claude',
    async people() { const s = await again(async () => { const r = await db.collection(base).get(); if (!r.docs.length && r.metadata?.fromCache) throw { code: 'unavailable' }; return r; }); return s.docs.map(d => d.data()).filter(d => d?.type === 'person').sort((a, b) => a.made - b.made); },
    savePerson: p => line(p.id, () => again(() => person(p.id).set({ ...p, type: 'person' }))),
    async removePerson(id) { for (const c of [days(id), person(id).collection('foods')]) { const s = await c.get(); for (const d of s.docs) await c.doc(d.id).delete(); } await person(id).delete(); },
    watchDays(id, cb, fail) {
      return days(id).onSnapshot(s => { const m = new Map(); s.docs.forEach(d => { m.set(d.id, d.data()); known.set(`${id}/${d.id}`, d.data()); }); cb(m, s.metadata); }, fail);
    },
    patchDay(id, date, patch) {
      const key = `${id}/${date}`, ref = days(id).doc(date), body = { date, ...patch };
      return line(key, async () => {
        let old = known.get(key); if (!old) { const s = await again(() => ref.get()); old = s.exists ? s.data() : null; }
        const next = merge(old, body); // null removes an entry
        if (old && !nulls(patch)) await again(() => ref.update(body)); else await again(() => ref.set(next));
        known.set(key, next);
      });
    },
    async foods(id) { const s = await again(() => person(id).collection('foods').get()); return s.docs.map(d => d.data()); },
    saveFood: (id, f) => line('f' + f.id, () => again(() => person(id).collection('foods').doc(f.id).set(f))),
    ...extras(),
  };
}
