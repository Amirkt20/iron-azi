// Boot, routes, and the few actions every page shares.
import { el, put, icon, plate, toast, PLATES, $, setCoach } from './ui.js';
import * as E from './core/engine.js';
import { ownFood, mealName, actName, unitName } from './core/names.js';
import { openStore } from './store/index.js';
import { merge } from './store/local.js';
import { todayView } from './views/today.js';
import { foodView } from './views/food.js';
import { moveView, moveDetail } from './views/move.js';
import { chartView } from './views/chart.js';
import { pickerView, onboardView, loginView, meView } from './views/people.js';
import { coachView } from './views/coach.js';
import { openEntry } from './views/entry.js';

const S = { store: null, people: [], me: null, days: new Map(), date: E.iso(), foods: [], ex: [], ix: null, draft: {}, ready: false };
const host = $('#app'); let view = null, unwatch = null, day0 = E.iso();
const tehran = /Tehran|Kabul/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '');

const app = {
  S, get view() { return view; }, defaults: { cal: tehran ? 'j' : 'g', week: tehran ? 6 : 1 },
  nextColor: () => S.people.length % PLATES.length,
  /** The profile with today's age and the weight that was true on the chosen day. */
  person(date = S.date) { const m = S.me; let kg = m.kg, best = ''; for (const [d, v] of S.days) if (v.w && d <= date && d > best) { best = d; kg = v.w; } const p = { ...m, age: E.fromIso(date).getFullYear() - m.born, kg, on: date }; if (m.aim) { if (date < m.aim.since) delete p.aim; else p.track = E.track(m.aim, S.days, date); } return p; },
  plan(date) { return E.plan(app.person(date)); },
  go(r) { if (location.hash === '#' + r) route(); else location.hash = r; },
  setDate(d) { if (d > E.iso()) return; S.date = d; view?.update(); },
  show(v) { view?.stop?.(); view = v; put(host, v.node); scrollTo(0, 0); },
  async patch(date, patch) {
    const body = { ...patch }; if (!S.days.get(date)?.limit) body.limit = app.plan(date).limit;
    const before = S.days.get(date); S.days.set(date, merge(before, { date, ...body })); view?.update();
    try { await S.store.patchDay(S.me.id, date, body); return true; } catch (e) { before ? S.days.set(date, before) : S.days.delete(date); view?.update(); toast(saveError(e)); return false; }
  },
  async remove(date, kind, x) { const old = S.days.get(date)?.[kind]?.[x.id] || x; if (await app.patch(date, { [kind]: { [x.id]: null } })) toast(`${x.name} deleted.`, ['Undo', () => app.patch(date, { [kind]: { [x.id]: old } })]); },
  undo(date, patch) { const o = {}; for (const k of ['meals', 'acts']) if (patch[k]) o[k] = Object.fromEntries(Object.keys(patch[k]).map(id => [id, null])); return app.patch(date, o); },
  async setWeight(date, w) { if (!(await app.patch(date, { w }))) return false; const newest = [...S.days].filter(([, v]) => v.w).map(([d]) => d).sort().pop(); return newest !== date || app.savePerson({ ...S.me, kg: w }, true); },
  async savePerson(p, quiet) { try { await S.store.savePerson(p); const i = S.people.findIndex(x => x.id === p.id); i < 0 ? S.people.push(p) : S.people.splice(i, 1, p); if (S.me?.id === p.id) S.me = p; if (quiet) view?.update(); return true; } catch (e) { toast(saveError(e)); return false; } },
  async addFood(f) { S.foods.push(f); S.ix = E.indexFoods(S.foods); try { await S.store.saveFood(S.me.id, f); } catch (e) { toast(saveError(e)); } },
  async enter(p, fresh) {
    unwatch?.(); S.me = p; setCoach(p.coach); S.draft.coach = null; S.days = new Map(); S.date = E.iso(); try { sessionStorage.setItem('aziz-me', p.id); } catch { /* private mode */ }
    S.foods = S.foods.filter(f => f.cat !== 'mine'); S.ix = E.indexFoods(S.foods);
    let first = true; await new Promise(res => { const t = setTimeout(() => { toast('Still waiting for your log. If the connection is weak, give it a moment.'); res(); }, 10000); unwatch = S.store.watchDays(p.id, (m, meta) => { S.days = m; if (first && !(meta?.fromCache && !m.size)) { first = false; clearTimeout(t); res(); } if (S.ready) view?.update(); }, e => { clearTimeout(t); toast(saveError(e)); res(); }); });
    S.store.foods(p.id).then(a => { if (a.length) { S.foods.push(...a.map(ownFood)); S.ix = E.indexFoods(S.foods); } }).catch(() => {});
    S.ready = true; if (fresh) location.hash = 'today'; route(); if (fresh) setTimeout(() => toast(`Welcome, ${p.name}.`), 400);
  },
  leave() { unwatch?.(); unwatch = null; S.me = null; S.ready = false; try { sessionStorage.removeItem('aziz-me'); } catch { /* fine */ } app.show(pickerView(app, S.people)); },
  async removeMe() { try { await S.store.removePerson(S.me.id); S.people = S.people.filter(x => x.id !== S.me.id); toast('Deleted.'); if (S.store.kind === 'api') return location.reload(); S.people.length ? app.leave() : (S.me = null, S.ready = false, app.show(onboardView(app))); } catch (e) { toast(saveError(e)); } },
  async exportCsv() {
    const q = v => `"${String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`, rows = [['date', 'type', 'name', 'amount', 'unit', 'minutes', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'limit_kcal', 'weight_kg']];
    [...S.days.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).forEach(d => { E.list(d.meals).forEach(m => rows.push([d.date, 'food', mealName(m, S.ix.byId), m.qty, unitName(m.unit), '', m.kcal, m.p, m.c, m.f, d.limit, d.w])); E.list(d.acts).forEach(a => rows.push([d.date, 'activity', actName(a, S.ex), '', '', a.min, a.kcal, '', '', '', d.limit, d.w])); if (d.w && !E.list(d.meals).length && !E.list(d.acts).length) rows.push([d.date, 'weight', '', '', '', '', '', '', '', '', d.limit, d.w]); });
    const csv = '\ufeff' + rows.map(r => r.map(q).join(',')).join('\n'), name = `iron-azi-${E.iso()}.csv`;
    try { if (S.store.download) { if (!(await S.store.download(name, csv, 'text/csv'))) toast('Downloads aren’t available here.'); return; } const u = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), a = el('a', { href: u, download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } catch { toast('The download didn’t work.'); }
  },
  install: null, /** The page and the header again, when something outside the diary changed. */ redraw() { drawGet(); view?.update(); }, boot,
};
const saveError = e => ({ quota_exceeded: 'Your log is full. Delete something to make room.', invalid_argument: 'You can’t save here. Ask the owner of this page to invite you as an Editor.', revoked: 'The connection to your log was closed. Open the page again.' }[e?.code] || 'That wasn’t saved. Check your connection and try again.');

/** Shows how many entries still wait for a connection (self-hosted version). */
function waitPill() { if (S.store.kind !== 'api') return null; const p = el('span.waitpill', { role: 'status' }), set = n => { p.hidden = !n; p.textContent = n ? `Offline, ${n} waiting` : ''; }; S.store.onwait = set; set(S.store.waiting); return p; }
const TABS = [['today', 'Today', 'today'], ['food', 'Food', 'plate'], ['add', 'Log', ''], ['train', 'Train', 'bell'], ['progress', 'Progress', 'chart']], OLD = { move: 'train', chart: 'progress' };
let last = '', get = null;
const drawGet = () => { if (get) put(get, app.install?.state === 'available' ? el('button.getapp', { type: 'button', title: 'Its own icon and window on this device', onclick: () => app.install.go() }, icon('down'), 'Install app') : null); };
function route() {
  if (!S.me || !S.ready) return; const h = location.hash.slice(1), [name, sub] = h.startsWith('move-') ? ['train', h.slice(5)] : [OLD[h] || h || 'today'];
  const make = { today: todayView, food: foodView, train: a => (sub ? moveDetail(a, sub) : moveView(a)), progress: chartView, me: meView, coach: coachView }[name] || todayView, tab = TABS.some(t => t[0] === name) ? name : name === 'me' ? '' : 'today';
  if (name === 'coach' && last && last !== 'coach') S.draft.coachFrom = last; last = name; view?.stop?.(); view = make(app); if (view.bare) { put(host, view.node); return scrollTo(0, 0); }
  const top = el('header.top', {}, el('a.mark', { href: '#today', 'aria-label': 'Iron Azi, today' }, 'IRON', el('span', { text: 'AZI' })), waitPill(), get = el('span'), window.claude ? el('claude-share') : null, el('button', { type: 'button', 'aria-label': `Profile of ${S.me.name}`, onclick: () => app.go('me') }, plate(PLATES[(S.me.color || 0) % PLATES.length], ([...S.me.name.trim()][0] || '?').toUpperCase())));
  const nav = el('nav.nav', { 'aria-label': 'Pages' }, TABS.map(([id, t, ic]) => (id === 'add' ? el('button.add', { type: 'button', 'aria-label': 'Log food or activity', onclick: () => openEntry(app) }, plate('#c5222a'), el('span', {}, icon('plus'), 'Log')) : el('a', { href: '#' + id, 'aria-current': id === tab ? 'page' : null }, icon(ic), t))));
  put(host, el('div.shell', {}, top, el('main', {}, view.node), nav)); drawGet(); view.update(); scrollTo(0, 0);
}
addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { const n = E.iso(); if (!document.hidden && n !== day0) { if (S.date === day0) S.date = n; day0 = n; if (S.ready) view?.update(); } }); // a phone left open overnight

async function boot() {
  const [foods, ex] = await Promise.all(['foods', 'exercises'].map(n => fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(n); return r.json(); }))); S.foods = foods; S.ex = ex; S.ix = E.indexFoods(foods);
  S.store ||= await openStore();
  if (S.store.session) { const s = await S.store.session(); if (!s) { app.show(loginView(app, await S.store.options().catch(() => null))); if (/signin=failed/.test(location.search)) { history.replaceState(null, '', location.pathname); toast('Google sign-in didn’t go through. Try again.'); } return; } }
  const ai = S.store.ai; ai?.open().then(ok => { if (!ok) S.store.ai = null; if (!ok || ai.images === false) S.ready && route(); }).catch(() => {});
  S.people = await S.store.people(); if (!S.people.length) return app.show(onboardView(app));
  let id = null; try { id = sessionStorage.getItem('aziz-me'); } catch { /* fine */ } const known = S.people.find(p => p.id === id) || (S.people.length === 1 && !S.people[0].lock ? S.people[0] : null); known ? await app.enter(known) : app.show(pickerView(app, S.people));
}
const start = saved => { if (saved?.draft) S.draft = saved.draft; boot().catch(e => { console.warn(e); const m = $('#bootmsg'); if (m) m.textContent = 'This didn’t open. Check your connection and reload the page.'; }); };
if (window.claude?.use) import('./desktop.js').then(m => m.desktop(app, () => openEntry(app))).catch(e => console.info(e)); // an app of its own on a computer
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ draft: JSON.parse(JSON.stringify(S.draft)) })); hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
if (!window.claude) { // on a website of its own it can be installed on a phone's home screen and opens without a connection
  document.head.append(el('link', { rel: 'manifest', href: 'manifest.webmanifest' }), el('meta', { name: 'apple-mobile-web-app-title', content: 'Iron Azi' }));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const offer = inst => { app.install = inst; app.redraw(); }; addEventListener('appinstalled', () => offer(null)); // Android and computers: the browser asks, from our own button
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer({ state: 'available', async go() { await e.prompt(); offer(null); } }); });
}
export { app };
