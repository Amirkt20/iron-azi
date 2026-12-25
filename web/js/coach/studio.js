// A customised coach has no ready films: this device draws the coach live, and photographs it for the places that need a picture.
import { look as tidy, sign, isAzi } from './look.js';

let tools; const load = () => (tools ||= Promise.all([import('./stage.js'), import('./moves.js'), import('./gym.js')]).then(([s, m, g]) => ({ Stage: s.Stage, VIEWS: s.VIEWS, MOVES: m.MOVES, SCENES: m.SCENES, makeGym: g.makeGym })).catch(e => { tools = null; throw e; }));
export const HERO = s => ({ az: 12, el: 3, d: 2.45, y: s === 'cheer' ? 1.045 : 1 }); // the same camera as the stills in media/ui (tools/stills.py)

const TRAIN = { az: 20, el: 2, d: 3.3, y: .82 };

/* ---- pictures, kept on this device ---- */
const EDITION = 2, keyOf = (l, kind, id) => `${sign(tidy(l))}:${EDITION}:${kind}:${id}`; // raise it when the 3D models change, so old pictures are taken again
const mem = new Map(); let db; const open = () => (db ||= new Promise(ok => { try { const r = indexedDB.open('azi-coach', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); setTimeout(() => ok(null), 1500); } catch { ok(null); } }));
const store = async (mode, f) => { const d = await open(); if (!d) return null; return new Promise(ok => { try { const t = d.transaction('p', mode), r = f(t.objectStore('p')); t.oncomplete = () => ok(r?.result ?? null); t.onerror = t.onabort = () => ok(null); } catch { ok(null); } }); };
/** Drops pictures of looks nobody uses any more. */
export const tidyUp = async signs => { const keys = await store('readonly', s => s.getAllKeys()); const old = (keys || []).filter(k => !signs.some(x => String(k).startsWith(`${x}:${EDITION}:`))); if (old.length) await store('readwrite', s => { old.forEach(k => s.delete(k)); }); };

const jobs = []; let busy = false, cam = {}, dead = false; // one small stage takes all the pictures, one at a time, when the page has a moment
const breath = () => new Promise(r => (globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 250 }) : setTimeout(r, 30)));
async function stageFor(l, kind) {
  const T = await load(), c = cam[kind]; if (c) { if (sign(c.look) !== sign(l)) { await c.stage.setLook(l); c.look = l; } return [c.stage, T]; }
  const cv = document.createElement('canvas'), st = await T.Stage.open(cv, kind === 'move' ? { look: l, preserve: true, dpr: 1, shadow: 1024, gym: T.makeGym } : { look: l, preserve: true, dpr: 1, shadow: 1024, bg: null, floor: false }); st.size(...(kind === 'move' ? [360, 360] : [420, 500])); cam[kind] = { stage: st, look: l }; return [st, T];
}
let rest; async function work() {
  if (busy) return; busy = true; clearTimeout(rest);
  while (jobs.length) { const j = jobs.shift(); try { if (dead) throw new Error('no 3D here'); if (j.kind === 'move') await breath(); const [st, T] = await stageFor(j.look, j.kind); if (j.kind === 'move') { st.setMove(T.MOVES[j.id]); st.frame(T.MOVES[j.id].poster || .42, 0); } else if (j.id === 'train') { st.setMove(T.MOVES.press); st.view = TRAIN; st.frame(.03, 0); } else { st.setMove(T.SCENES[j.id]); st.view = HERO(j.id); st.frame({ cross: .1, hello: .12, cheer: .25, think: .2, flex: .5 }[j.id] || 0, .5); } const b = await new Promise(ok => st.r.domElement.toBlob(ok, j.kind === 'move' ? 'image/jpeg' : 'image/webp', .86)); if (!b) throw new Error('no picture'); store('readwrite', s => s.put(b, j.key)); j.ok(b); } catch (e) { if (/WebGL|context|3D/i.test(String(e?.message))) dead = true; j.no(e); } }
  busy = false; rest = setTimeout(() => { for (const c of Object.values(cam)) c.stage.dispose(); cam = {}; }, 9000);
}
/** kind 'move' or 'scene' → the address of a picture of this coach. */
export function picture(l, kind, id) {
  const look = tidy(l), key = keyOf(l, kind, id); if (mem.has(key)) return mem.get(key);
  const p = store('readonly', s => s.get(key)).then(b => b || new Promise((ok, no) => { const j = { look, kind, id, key, ok, no }; kind === 'scene' ? jobs.unshift(j) : jobs.push(j); work(); })).then(b => URL.createObjectURL(b)); mem.set(key, p); p.catch(() => mem.delete(key)); return p;
}

/** A picture taken earlier, or null. */
export const kept = async (l, kind, id) => { const key = keyOf(l, kind, id); if (!mem.has(key)) { const b = await store('readonly', s => s.get(key)); if (!b) return null; mem.set(key, Promise.resolve(URL.createObjectURL(b))); } return mem.get(key); };
/** Keeps what a canvas shows right now; call it in the same breath as the drawing. */
export const keep = (l, kind, id, canvas) => { const key = keyOf(l, kind, id); canvas.toBlob(b => { if (b) store('readwrite', s => s.put(b, key)); }, 'image/webp', .86); };
/** Live coach on a canvas. scene: transparent, for the page; otherwise in the gym, doing exercises. */
export async function live(canvas, l, { scene = false, turn = false, orbit = false, shadow = 1024 } = {}) { const T = await load(), st = await T.Stage.open(canvas, scene ? { look: l, bg: null, floor: false, orbit: turn, shadow } : { look: l, orbit, shadow, gym: T.makeGym }); return { stage: st, ...T }; }
