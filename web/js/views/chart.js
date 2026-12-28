import { el, put, add, num, kg, btn, iconBtn, choices, dateText, monthText } from '../ui.js';
import * as E from '../core/engine.js';
import { SLOTS } from '../core/say.js';
import { mealName } from '../core/names.js';
import { columns, weightLine } from '../chart.js';
import { barbell, weigh } from './today.js';
import { goalPanel } from './goal.js';

export function chartView(app) {
  const { S } = app, root = el('div'), body = el('div', { style: { display: 'grid', gap: '20px' } }), C = (S.draft.chart ||= { mode: 'week', at: E.iso() }); let stops = [];
  const full = d => dateText(d, S.me.cal), dm = d => dateText(d, S.me.cal, { day: 'numeric', month: 'short' }), cell = (v, t) => el('div', {}, el(v.length > 5 ? 'b.long' : 'b', { text: v }), el('span', { text: t }));
  const get = id => ({ ...(S.days.get(id) || {}), date: id });
  function update() {
    stops.forEach(f => f()); stops = []; const plan = app.plan(), teen = plan.mode === 'teen', now = E.iso(), ids = C.mode === 'day' ? [C.at] : C.mode === 'week' ? E.weekOf(C.at, S.me.week) : E.monthOf(C.at, S.me.cal), r = E.range(ids.map(get), plan.limit), a = E.fromIso(ids[0]), z = E.fromIso(ids[ids.length - 1]);
    const move = d => { C.at = E.addDays(d > 0 ? ids[ids.length - 1] : ids[0], d); update(); }, name = C.mode === 'day' ? (C.at === now ? 'Today' : full(a)) : C.mode === 'week' ? `${dm(a)} – ${dm(z)}` : monthText(a, S.me.cal), last = ids[ids.length - 1] >= now;
    const pager = el('div.pager', {}, iconBtn('prev', 'Earlier', () => move(-1)), el('span', { text: name }), last ? el('span', { style: { width: '44px' } }) : iconBtn('next', 'Later', () => move(1)));
    if (C.mode === 'day') return drawDay(pager, r.days[0], plan, teen);
    const word = C.mode, diff = Math.abs(r.diff), finding = !r.counted ? `No full day logged this ${word} yet.` : r.diff < 0 ? `${num(diff)} kcal under your limit this ${word}.` : r.diff > 0 ? `${num(diff)} kcal over your limit this ${word}.` : `Exactly on your limit this ${word}.`;
    const chartBox = el('div'), rows = r.days.map((d, i) => { const t = E.fromIso(d.date), day = dateText(t, S.me.cal, { day: 'numeric' }); return { id: d.date, eat: d.eat, limit: d.limit, burn: d.burn, on: d.enough || d.date === now, today: d.date === now, title: full(t), label: C.mode === 'week' ? dateText(t, S.me.cal, { weekday: 'short' }) : (i % 5 === 0 && ids.length - i > 2) || i === ids.length - 1 ? day : '', sub: C.mode === 'week' ? day : '' }; });
    const over = r.days.some(d => d.logged && d.eat > d.limit), days = n => `${num(n)} ${n === 1 ? 'day' : 'days'}`;
    put(body, pager, el('h2.finding', { text: finding }), el('div.score', {}, cell(num(r.eat), 'kcal eaten'), cell(num(r.avg), 'kcal a day on average'), teen ? cell(num(r.minutes), 'minutes trained') : cell(r.counted ? kg(r.kg) : '–', !r.counted ? 'effect on weight' : r.kg <= 0 ? 'lighter, estimated' : 'heavier, estimated')),
      el('div.panel', {}, el('div.legend', { style: { 'margin-bottom': '10px' } }, el('span', {}, el('i.dot', { style: { background: 'var(--cblue)' } }), 'Up to your limit'), over ? el('span', {}, el('i.dot', { style: { background: 'var(--cred)' } }), 'Over your limit') : null, el('span', {}, el('i.dash', { style: { color: 'var(--chalk)' } }), 'Limit: your weight holds')), chartBox),
      el('p.mut', { text: r.counted ? `Counted from ${days(r.counted)}. Your limits for those days add up to ${num(r.limit)} kcal, and training burned ${num(r.burn)} kcal.` : 'Every day you log your food becomes a column here.' }), r.skipped ? el('p.note', { text: `Faded columns are unfinished days. ${days(r.skipped)} had less than half your limit logged, so ${r.skipped === 1 ? 'it is' : 'they are'} left out of the weight estimate. If that really was everything, tap “Finish the day” on that day.` }) : null, teen ? null : goalPanel(app, stops), teen ? null : weightBox(ids, r), table(r));
    stops.push(columns(chartBox, rows, { onpick: x => { C.mode = 'day'; C.at = x.id; seg(); update(); } }));
  }
  function drawDay(pager, d, plan, teen) {
    d.meals = d.meals.map(m => ({ ...m, name: mealName(m, S.ix.byId) })); const f = d.eat - d.limit, top = [...d.meals].sort((x, y) => y.kcal - x.kcal).slice(0, 6), mx = top[0]?.kcal || 1, by = SLOTS.map(s => ({ ...s, k: d.meals.filter(m => (m.slot || 'd') === s.id).reduce((x, m) => x + m.kcal, 0) })).filter(s => s.k);
    put(body, pager, el('h2.finding', { text: !d.logged ? 'Nothing logged that day.' : f <= 0 ? `${num(-f)} kcal under your limit.` : `${num(f)} kcal over your limit.` }), el('div.panel', { style: { overflow: 'hidden', 'padding-block': '6px' } }, barbell(d, plan), by.length ? el('div.legend', { style: { 'padding-bottom': '12px' } }, by.map(s => el('span', {}, el('i.dot', { style: { background: `var(--${s.id})` } }), `${s.name} ${num(s.k)}`))) : null), el('div.score', {}, cell(num(d.eat), 'kcal eaten'), cell(num(d.burn), 'kcal burned training'), teen ? cell(num(d.minutes), 'minutes trained') : cell(d.logged ? kg(d.kg) : '–', !d.logged ? 'effect on weight' : d.kg <= 0 ? 'lighter, estimated' : 'heavier, estimated')),
      d.logged ? el('div', {}, el('h3', { text: 'Where most of it came from' }), el('ul.list', {}, top.map(m => el('li.item', { style: { 'grid-template-columns': 'minmax(0,1fr) auto' } }, el('div', {}, el('b', { dir: 'auto', text: m.name }), el('div.prog.cool', { style: { 'margin-top': '6px' } }, el('i', { style: { width: `${m.kcal / mx * 100}%` } }))), el('span.k', { text: num(m.kcal) }))))) : null,
      btn('Open this day’s log', () => { app.setDate(d.date); app.go('today'); }, 'wide'));
  }
  function weightBox(ids, r) {
    const pts = ids.map((id, i) => ({ x: i, kg: S.days.get(id)?.w, title: full(E.fromIso(id)) })).filter(p => p.kg), box = el('div'), head = el('div.rowhead', {}, el('h3', { text: 'Body weight' }), btn('Log weight', () => weigh(app), '', 'scale'));
    if (!pts.length) return el('div.panel', {}, head, el('p.mut', { text: 'Weigh in once or twice a week. Then you can see how close my estimate is to the scale.' }));
    let w = pts[0].kg; const est = []; r.days.forEach((d, i) => { if (i < pts[0].x || d.date > E.iso()) return; est.push({ x: i, kg: w }); if (d.logged && d.enough) w += d.kg; });
    queueMicrotask(() => stops.push(weightLine(box, pts, est, ids.length))); return el('div.panel', {}, head, el('div.legend', {}, el('span', {}, el('i.dot', { style: { background: 'var(--cgold)', 'border-radius': '50%' } }), 'Scale'), el('span', {}, el('i.dash', { style: { color: 'var(--cblue)', 'border-top-style': 'dotted' } }), 'Estimate from calories')), box);
  }
  const table = r => {
    const cells = d => [dateText(E.fromIso(d.date), S.me.cal, { weekday: 'short', day: 'numeric', month: 'short' }), num(d.eat), d.logged ? `${num(Math.abs(d.diff))} ${d.diff > 0 ? 'over' : 'under'}` : '–', d.burn ? num(d.burn) : '–'];
    const head = el('tr', {}, ['Day', 'Eaten', 'Limit', 'Burned'].map(h => el('th', { text: h }))), rows = r.days.filter(d => d.logged || d.burn).map(d => el('tr', {}, cells(d).map(c => el('td', { text: c }))));
    return el('details', {}, el('summary', { text: 'Show as a table' }), el('table', {}, el('thead', {}, head), el('tbody', {}, rows)));
  };
  const segBox = el('div'), seg = () => put(segBox, choices([{ id: 'day', name: 'Day' }, { id: 'week', name: 'Week' }, { id: 'month', name: 'Month' }], C.mode, v => { C.mode = v; if (C.at > E.iso()) C.at = E.iso(); update(); }, 'seg')); seg();
  add(root, el('header.banner.plain', {}, el('div.wrap', { style: { width: '100%', 'max-width': '900px' } }, el('h1', { text: 'Progress' }))));
  add(root, el('div.wrap', { style: { 'max-width': '900px' } }, el('div', { style: { 'padding-bottom': '16px' } }, segBox), body, el('div', { style: { height: '26px' } })));
  return { node: root, update, stop: () => stops.forEach(f => f()) };
}
