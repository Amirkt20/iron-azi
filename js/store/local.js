// Keeps everything in this browser. Used outside Claude and as the safety net when shared storage is out of reach.
const KEY = 'azizjoon-v1'; let mem = null;
const read = () => { if (mem) return mem; try { mem = JSON.parse(localStorage.getItem(KEY)) || null; } catch { /* storage blocked */ } return (mem ||= { people: {}, days: {}, foods: {} }); };
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); return true; } catch { return false; } };
export const merge = (a, b) => { const o = { ...(a || {}) }; for (const [k, v] of Object.entries(b)) { if (v === null) delete o[k]; else o[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(o[k], v) : v; } return o; };
export function localStore(note) {
  const subs = {}; const emit = id => subs[id]?.(new Map(Object.entries(read().days[id] || {})));
  return {
    kind: 'local', note,
    async people() { return Object.values(read().people); },
    async savePerson(p) { read().people[p.id] = p; write(); navigator.storage?.persist?.().catch(() => {}); }, // ask the browser not to clear the diary when space runs low
    async removePerson(id) { const m = read(); delete m.people[id]; delete m.days[id]; delete m.foods[id]; write(); },
    watchDays(id, cb) { subs[id] = cb; queueMicrotask(() => emit(id)); return () => { delete subs[id]; }; },
    async patchDay(id, date, patch) { const m = read(); (m.days[id] ||= {})[date] = merge(m.days[id][date], { date, ...patch }); write(); emit(id); },
    async foods(id) { return Object.values(read().foods[id] || {}); },
    async saveFood(id, f) { (read().foods[id] ||= {})[f.id] = f; write(); },
    ai: null,
  };
}
