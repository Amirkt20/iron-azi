// A goal weight with a date: the fields with their answer, the sheet that changes them, and how far along someone is.
import { el, put, num, kg, icon, btn, sheet, toast, numBox, toNum, dateText } from '../ui.js';
import * as E from '../core/engine.js';
import { weightLine } from '../chart.js';

const kgs = v => `${num(v, 1)}\u00a0kg`, row = (a, b) => el('div', {}, el('span', { text: a }), el('b', { text: b })), many = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
/** A date in the person's own calendar. The year is left out as long as nobody can mistake it. */
export function dayText(s, cal) { const o = { day: 'numeric', month: 'long' }, far = Math.abs(E.daysBetween(E.iso(), s)) > 320; return dateText(E.fromIso(s), cal, far ? { ...o, year: 'numeric' } : o).replace(/ AP$/, '').replace(' ', '\u00a0'); }
export const goalText = (a, cal) => `${kgs(a.kg)} by ${dayText(a.by, cal)}`;
/** Kilos a week: the average over the days that are left, or what the chosen pace gives. */
export const weekly = pl => { const r = pl.road, end = r?.state === 'on' ? r.days : r?.state === 'fast' && r.eta ? E.daysBetween(E.iso(), r.eta) : 0; return end > 0 ? r.left / end * 7 : pl.weekly; };
/** A changed goal counts from today. Where the journey began is kept (kg0, day0), so the progress already made still shows. */
export function newAim(old, goal, by, now) {
  if (old && old.kg === goal && old.by === by) return old;
  const a = { kg: goal, by, from: now, since: E.iso() }, k0 = old?.kg0 ?? old?.from; return old && old.kg < now && k0 > now + .04 ? { ...a, kg0: k0, day0: old.day0 ?? old.since } : a;
}

/** Goal weight and date with the answer under them while someone types. `d` holds what was typed: aimKg, aimBy, and auto while the date is only my suggestion. */
export function aimFields(p, d, cal, { now = false, old = null, days = new Map(), was = p.kg } = {}) {
  const today = E.iso(), last = E.addDays(today, 3 * 365), out = el('div.answer', { role: 'status' }), who = x => ({ ...p, goal: 'lose', care: false, aim: null, track: null, on: today, ...x });
  const aimed = () => { const aim = newAim(old, d.aimKg, d.aimBy, p.kg), all = new Map(days); if (Math.abs(p.kg - was) > .04) all.set(today, { w: p.kg }); return E.plan(who({ aim, track: E.track(aim, all, today) })); };
  /** What still stands in the way, in words, or null. */
  const problem = () => {
    if (now && !(p.kg >= 25 && p.kg <= 300)) return 'Enter your weight now, between 25 and 300 kg.'; if (!(d.aimKg > 0)) return 'Enter your goal weight.';
    const { minKg } = E.plan(who()); if (d.aimKg > p.kg - .1) return `Your goal has to be below your weight now, ${kgs(p.kg)}.`; if (d.aimKg < minKg - .05) return `At your height I don’t plan below ${kgs(minKg)}.`;
    if (!d.aimBy) return 'Pick the date you want to be there.'; if (d.aimBy <= today) return 'Pick a date after today.'; if (d.aimBy > last) return 'Pick a date within the next three years.';
    const r = aimed().road; return r?.state === 'fast' && !r.eta ? `With safe numbers your weight would level off around ${kgs(r.flat)}. Pick a goal above that.` : null;
  };
  /** Until someone picks a date, it's the one a steady pace leads to. */
  const suggest = () => { if (d.aimBy && !d.auto) return; const b = E.plan(who()), n = d.aimKg < p.kg - .05 && d.aimKg >= b.minKg - .05 ? E.daysTo(p, d.aimKg, b.mode === 'lose' ? b.goal - b.need : b.limit - 300) : NaN; d.auto = true; d.aimBy = n < 3 * 365 - 1 ? E.addDays(today, Math.ceil(n) + 1) : ''; by.value = d.aimBy; };
  const draw = () => {
    const bad = problem(); if (bad) return put(out, el('p.mut', { text: d.aimKg > 0 || now && !(p.kg >= 25) ? bad : 'Type your goal weight and I’ll suggest a date at a steady pace. You can change it.' }));
    const pl = aimed(), r = pl.road, day = dayText(d.aimBy, cal); out.classList.add('on'); const work = pl.need ? ` with ${num(pl.minutes)} minutes of training` : '';
    if (r.state === 'fast') return put(out, el('div.note.warn.stack', {}, el('p', {}, el('b', { text: `${kgs(d.aimKg)} by ${day} is too fast. ` }), `The least I’d plan for you is ${num(pl.goal)} kcal a day${work}. That gets you to about ${kgs(r.end)} by then, and to ${kgs(d.aimKg)} around ${dayText(r.eta, cal)}.`), btn(`Make it ${dayText(r.eta, cal)}`, () => { d.aimBy = by.value = r.eta; d.auto = false; draw(); }, 'wide')));
    put(out, el('div', {}, el('div.big', { text: num(pl.goal) }), el('p', { text: `kcal a day at most, and you reach ${kgs(d.aimKg)} by ${day}.` })), el('div.facts', {}, row('Pace', `about ${kg(weekly(pl))} a week`), pl.need ? row('Train each day', `${num(pl.minutes)} min`) : row(`On a day with ${num(pl.minutes)} min of training`, `${num(E.allow(pl, pl.exKcal))} kcal`)),
      pl.need ? el('p.small.mut', { text: 'Eating less than this isn’t safe, so the rest comes from training.' }) : pl.deficit > Math.min(750, pl.limit * .3) ? el('p.small.mut', { text: 'That’s a hard pace. A later date is easier to keep up.' }) : null);
  };
  const typed = () => { suggest(); draw(); }, field = (label, i) => el('label.field', {}, el('span', { text: label }), i);
  const goal = numBox('aimkg', d.aimKg, { d: 1, ph: 'For example 70', oninput: e => { d.aimKg = Math.round(toNum(e.target.value) * 10) / 10 || null; typed(); } }), pick = e => { d.aimBy = e.target.value; d.auto = !d.aimBy; draw(); }, by = el('input', { id: 'aimby', type: 'date', min: E.addDays(today, 1), max: last, value: d.aimBy || '', oninput: pick, onchange: pick });
  const nowBox = now && numBox('aimnow', p.kg, { d: 1, oninput: e => { p.kg = Math.round(toNum(e.target.value) * 10) / 10 || 0; typed(); } });
  draw(); return { plan: aimed, node: el('div.stack', {}, now ? el('div.two', {}, field('Weight now in kg', nowBox), field('Goal weight in kg', goal)) : field('Goal weight in kg', goal), field('By which date', by), out), problem, moved: () => Math.abs(p.kg - was) > .04 };
}

export function goalSheet(app) {
  const { S } = app, a = S.me.aim, today = E.iso(), p = app.person(today), was = E.plan(p).road?.state, over = !a || was === 'late' || was === 'done', d = { aimKg: was === 'done' ? null : a?.kg, aimBy: over ? '' : a.by, auto: over }, f = aimFields(p, d, S.me.cal, { now: true, old: a, days: S.days });
  const save = async () => {
    const bad = f.problem(); if (bad) return toast(bad); const aim = newAim(a, d.aimKg, d.aimBy, p.kg);
    if (f.moved() && !(await app.setWeight(today, p.kg))) return; if (!(await app.savePerson({ ...S.me, goal: 'lose', aim }, true))) return; s.close(); toast(`Goal set: at most ${num(app.plan(today).goal)} kcal a day.`);
  };
  const drop = async () => { const { aim, ...me } = S.me; if (await app.savePerson(me, true)) { s.close(); toast('Goal removed. I plan by pace again.', ['Undo', () => app.savePerson({ ...S.me, aim }, true)]); } };
  const s = sheet({ title: 'Goal weight', body: [f.node], foot: [a ? btn('Remove goal', drop) : btn('Cancel', () => s.close()), btn('Save goal', save, 'pri')] }); if (!a && matchMedia('(pointer:fine)').matches) s.node.querySelector('#aimkg').focus();
}

const start = r => r.kg0 ?? r.from;
/** The goal in one line: how far along, how long to go, and what's worth knowing now. */
export function goalStrip(app, plan) {
  const r = plan.road, cal = app.S.me.cal, box = (title, sub, ic, way) => el(`button.aim${way ? '' : '.plain'}`, { type: 'button', onclick: () => goalSheet(app) }, icon('today'), el('span.t', {}, el('b', { text: title }), el('small', { text: sub })), way, icon(ic));
  if (!r) return plan.mode === 'lose' ? box('Set a goal weight and date', 'I’ll work out the most you can eat in a day to get there.', 'plus') : null;
  if (r.state === 'done') return box(`You’re at ${kgs(r.kg)}. Goal reached.`, 'Eat up to your limit to stay there, or set the next goal.', 'next'); if (r.state === 'late') return box(`${kgs(r.left)} to go to ${kgs(r.kg)}`, `${dayText(r.by, cal)} has passed. Pick a new date and I’ll work it out again.`, 'next');
  const p = app.person(), off = r.at > r.since ? r.now - E.planned(p, r.at) : 0, old = E.daysBetween(r.at, E.iso()), at = k => `${Math.min(100, Math.max(0, (start(r) - k) / (start(r) - r.kg) * 100))}%`;
  const news = old > 9 ? `Last weighed ${many(old, 'day')} ago. Step on the scale so I can check your daily maximum.` : r.state === 'fast' ? `At a safe pace you’re there ${r.eta ? `around ${dayText(r.eta, cal)}` : 'later'}.` : off > .45 ? `${kgs(off)} behind plan, so your daily maximum is a little lower.` : off < -.45 ? `${kgs(-off)} ahead of plan.` : '';
  return box(goalText(r, cal), `${kgs(r.left)} to go, ${many(r.days, 'day')} left.${news ? ' ' + news : ''}`, 'next', el('span.way', { 'aria-hidden': 'true' }, num(start(r), 1), el('i', {}, el('u', { style: { width: at(r.now) } }), el('s', { style: { left: at(E.planned(p, E.iso())) } }), el('em', { style: { left: at(r.now) } })), num(r.kg, 1)));
}

/** The whole way from the first day to the goal, with every weigh-in on it. */
export function goalPanel(app, stops) {
  const { S } = app, today = E.iso(), p = app.person(today), plan = E.plan(p), r = plan.road, cal = S.me.cal; if (!r) return goalStrip(app, plan);
  const d0 = r.day0 ?? r.since, end = [r.by, r.eta || '', today].sort().pop(), x = d => E.daysBetween(d0, d), n = x(end), short = d => dateText(E.fromIso(d), cal, { day: 'numeric', month: 'short' });
  const pts = [...S.days].filter(([d, v]) => v?.w && d >= d0 && d <= today).sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, v]) => ({ x: x(d), kg: v.w, title: dateText(E.fromIso(d), cal) })); if (pts[0]?.x !== 0) pts.unshift({ x: 0, kg: start(r), title: `${dateText(E.fromIso(d0), cal)}, start` });
  const len = E.daysBetween(r.since, r.state === 'fast' && r.eta ? r.eta : r.by), path = Array.from({ length: 25 }, (_, i) => { const d = E.addDays(r.since, Math.round(len * i / 24)); return { x: x(d), kg: E.planned(p, d) }; }), box = el('div'), lost = start(r) - r.now;
  queueMicrotask(() => stops.push(weightLine(box, pts, [], n + 1, { path, goal: { x: x(r.state === 'fast' && r.eta ? r.eta : r.by), kg: r.kg }, ends: [short(d0), short(end)], label: `The way to ${kgs(r.kg)}` })));
  const text = r.state === 'done' ? `You’re at ${kgs(r.now)}. Goal reached.` : `${lost > .04 ? `${kgs(lost)} down, ` : lost < -.04 ? `${kgs(-lost)} up, ` : ''}${kgs(r.left)} to go${r.days > 0 ? `, ${many(r.days, 'day')} left` : ''}.${plan.mode === 'lose' && r.state !== 'late' ? ` At most ${num(plan.goal)} kcal a day gets you there${r.state === 'fast' && r.eta ? ` around ${dayText(r.eta, cal)}` : ''}.` : ''}`;
  return el('div.panel.stack', {}, el('div.rowhead', { style: { margin: 0 } }, el('h3', { text: goalText(r, cal) }), btn(r.state === 'late' ? 'Pick a new date' : r.state === 'done' ? 'Next goal' : 'Change', () => goalSheet(app), '', 'pen')), el('div.legend', {}, el('span', {}, el('i.dot', { style: { background: 'var(--cgold)', 'border-radius': '50%' } }), 'Scale'), el('span', {}, el('i.dash', { style: { color: 'var(--chalk)' } }), 'Plan')), box, el('p.mut', { text }));
}
