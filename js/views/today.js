import { el, put, add, num, kg, icon, iconBtn, btn, coach, trainImg, toast, sheet, dateText, timeText, numBox, toNum, coachName } from '../ui.js';
import * as E from '../core/engine.js';
import { today as say, closing, SLOTS } from '../core/say.js';
import { mealName, actName, qtyText, unitName } from '../core/names.js';
import { openEntry, reviewText, photoEntry } from './entry.js';
import { goalStrip, goalText } from './goal.js';

const seen = new Set(); // plates already on the bar; only a new one slides in
/** The day as a loaded barbell: one plate per food, as wide as its calories. The sleeve ends at the limit, the blue mark is the goal. */
export function barbell(t, plan, fresh = false) {
  const lim = t.limit + t.burn, goal = plan.mode === 'lose' ? Math.min(E.allow(plan, t.burn), lim) : null, max = Math.max(lim * 1.05, t.eat * 1.02, 1000), pc = v => `${Math.min(100, v / max * 100)}%`, plates = []; let at = 0;
  const pl = (a, b, color, m, isNew) => el(`div.pl${isNew ? '.in' : ''}`, { title: `${m.name}, ${num(m.kcal)} kcal`, style: { left: pc(a), width: `calc(${(b - a) / max * 100}% - 2px)`, '--c': color } });
  for (const s of SLOTS) for (const m of t.meals.filter(x => (x.slot || 'd') === s.id)) { const a = at, b = at += m.kcal, isNew = fresh && !seen.has(m.id); seen.add(m.id); if (b <= a) continue; if (a < lim) plates.push(pl(a, Math.min(b, lim), `var(--${s.id})`, m, isNew)); if (b > lim) plates.push(pl(Math.max(a, lim), b, 'var(--cred)', m, isNew)); }
  const mark = (cls, v, label) => el(`div.mark1.${cls}.${v / max > .45 ? 'r' : 'l'}`, { style: { left: pc(v) } }, el('b', { text: `${label} ${num(v)}` }));
  const ticks = []; for (let v = 500; v < max * .97; v += max > 4200 ? 1000 : 500) if (!goal || goal - v > max * .30 || v - goal > max * .06) ticks.push(el('span.tick', { style: { left: pc(v) }, text: num(v) }));
  return el('div.bar', { role: 'img', 'aria-label': `${num(t.eat)} of ${num(lim)} kcal${goal ? `, goal ${num(goal)}` : ''}` }, el('div.shaft'), el('div.load', {}, el('div.sleeve', { style: { width: pc(lim) } }), plates, ticks, mark('lim', lim, t.burn ? 'Limit + training' : 'Limit'), goal && goal < lim - max * .015 ? mark('goal', goal, 'Goal') : null), el('div.collar'));
}
const SAMPLES = ['Three Subway sandwiches', '2 eggs, toast and a coffee', 'Walked for 3 hours', 'Ghormeh sabzi with rice', '10,000 steps'];

export function todayView(app) {
  const { S } = app, azi = coach('hello'), root = el('div'), sayBox = el('p.say'), total = el('div.num'), barBox = el('div', { style: { 'grid-area': 'bar' } }), score = el('section.score'), aim = el('div'), meals = el('section.sect'), acts = el('section.sect'), job = el('section.sect'), jobBox = el('div.job'), trainer = trainImg(), extra = el('section.sect'), dayNav = el('div.daynav'); let mood = '', drawn = false;
  const input = el('input', { id: 'quicktext', type: 'text', autocomplete: 'off', enterkeyhint: 'done', placeholder: 'What did you eat or do?', 'aria-label': 'What did you eat or do?', value: S.draft.quick || '', oninput: e => { S.draft.quick = e.target.value; } });
  const file = el('input', { id: 'quickphoto', type: 'file', accept: 'image/*', hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) photoEntry(app, f); } });
  const form = el('form', { onsubmit: e => { e.preventDefault(); const v = input.value.trim(); if (!v) return input.focus(); reviewText(app, v, () => { input.value = ''; S.draft.quick = ''; }); } }, input, S.store.ai && S.store.ai.images !== false ? el('button.cam', { type: 'button', 'aria-label': 'Photo of your meal', title: 'Photo of your meal', onclick: () => file.click() }, icon('cam')) : el('span'), el('button.go', { 'aria-label': 'Work it out', title: 'Work it out' }, icon('next')), file);
  const hints = el('div.hints', {}, SAMPLES.map(h => el('button', { type: 'button', text: h, onclick: () => { input.value = h; S.draft.quick = h; input.focus(); } })));
  azi.node.append(el('button.restyle', { type: 'button', 'aria-label': `Change how ${coachName()} looks`, title: 'Change your coach', onclick: () => app.go('coach') }, icon('pen')));
  add(root, [el('div.hero', {}, el('div.wrap', {}, dayNav, el('div.herogrid', {}, total, sayBox, azi.node, barBox))), el('div.wrap', {}, el('section.quick', {}, form, hints), el('div', { style: { height: '14px' } }), score, aim, el('div.cols', {}, el('div', {}, meals), el('div', {}, job, acts, extra)))]);

  function update() {
    const p = app.person(), plan = app.plan(), doc = S.days.get(S.date), t = E.day(doc, plan.limit), isToday = S.date === E.iso(), hour = new Date().getHours(), feed = plan.mode === 'under' || plan.mode === 'care', most = E.allow(plan, t.burn); t.meals = t.meals.map(m => ({ ...m, name: mealName(m, S.ix.byId) }));
    put(dayNav, iconBtn('prev', 'Previous day', () => app.setDate(E.addDays(S.date, -1))), el('span', { text: isToday ? `Today, ${dateText(new Date(), S.me.cal, { weekday: 'short', day: 'numeric', month: 'long' })}` : dateText(E.fromIso(S.date), S.me.cal) }), isToday ? null : iconBtn('next', 'Next day', () => app.setDate(E.addDays(S.date, 1))), isToday ? null : btn('Today', () => app.setDate(E.iso())));
    const line = say({ name: S.me.name, t, plan, hour, past: !isToday, to: plan.road?.state === 'on' ? goalText(plan.road, S.me.cal) : '', seed: +S.date.replace(/-/g, '') + Math.floor(hour / 4) + t.meals.length });
    sayBox.textContent = line.text; if (line.mood !== mood) { mood = line.mood; azi.scene(mood, mood === 'cheer' || mood === 'flex' ? 'cross' : null); }
    put(total, el('strong', { text: num(t.eat) }), el('span', { text: `kcal eaten of ${num(plan.mode === 'lose' ? most : t.limit + t.burn)}` }));
    put(barBox, barbell(t, plan, drawn)); drawn = true;
    const left = (plan.mode === 'lose' ? most : plan.goal + t.burn) - t.eat, cell = (v, s) => el('div', {}, el(v.length > 5 ? 'b.long' : 'b', { text: v }), el('span', { text: s }));
    put(score, cell(num(Math.abs(left)), left >= 0 ? (feed ? 'kcal still to eat' : 'kcal left to goal') : 'kcal over goal'), cell(num(t.burn), 'kcal burned training'), plan.mode === 'teen' ? cell(num(t.minutes), 'minutes of moving') : effect(t, plan, isToday && !doc?.closed, cell));
    put(aim, isToday ? goalStrip(app, plan) : null);
    put(meals, el('header', {}, el('h2', { text: isToday ? 'On the bar today' : 'On the bar' }), btn('Add food', () => app.go('food'), '', 'plus')), t.meals.length ? SLOTS.map(s => { const a = t.meals.filter(m => (m.slot || 'd') === s.id); return a.length ? el('div', {}, el('div.slot', { style: { '--c': `var(--${s.id})` } }, el('i'), s.name, el('span', { text: `${num(a.reduce((x, m) => x + m.kcal, 0))} kcal` })), el('ul.list', {}, a.map(m => row(m, 'meals')))) : null; }) : el('div.empty', {}, el('b', { text: 'Nothing logged yet' }), el('span', { text: 'Type it above, take a photo, or pick it from the food list.' })),
      t.meals.length ? el('p.small.mut', { style: { 'margin-top': '10px' }, text: `Protein ${num(t.p)} g · Carbs ${num(t.c)} g · Fat ${num(t.f)} g` }) : null);
    const need = plan.minutes, done = Math.min(100, t.minutes / need * 100), ready = t.minutes >= need;
    put(job, put(jobBox, trainer, el('div.txt', { style: { display: 'grid', gap: '6px' } }, el('h3', { text: ready ? 'Training done' : `${num(need)} minutes with ${coachName()}` }), el('p', { text: ready ? 'Anything more today is a bonus. Rest counts too.' : plan.mode === 'lose' ? `About ${num(plan.exKcal)} kcal at your height and weight${plan.need ? ', and part of your plan' : '. You can eat that on top'}. New to this? Start with ${num(plan.start)} minutes.` : plan.mode === 'teen' ? 'Play, bike, dance: it all counts. The WHO suggests 60 minutes a day at your age.' : 'To stay strong, not to lose weight.' })), el('div.prog', {}, el('i', { style: { width: `${done}%` } })), el('div.row', {}, el('span', { style: { 'margin-right': 'auto', 'font-weight': 600 }, text: `${num(t.minutes)} of ${num(need)} min` }), btn(ready ? 'Train more' : 'Start training', () => app.go('train'), 'pri', 'play'))));
    put(acts, el('header', {}, el('h2', { text: 'Activity' }), btn('Add activity', () => openEntry(app, 'act'), '', 'plus')), t.acts.length ? el('ul.list', {}, t.acts.map(a => row({ ...a, name: actName(a, S.ex) }, 'acts'))) : el('div.empty', {}, el('span', { text: 'Type something like “ran for 3 hours” or “cleaned the house 40 min” above and I’ll work out what it burned.' })));
    const w = doc?.w; put(extra, el('div.panel.stack', {}, el('div', { style: { display: 'flex', 'align-items': 'center', gap: '14px' } }, icon('scale'), el('div', { style: { 'margin-right': 'auto' } }, el('b', { style: { 'font-weight': 600 }, text: 'Body weight' }), el('div.small.mut', { text: w ? `${num(w, 1)} kg on this day` : `Last: ${num(p.kg, 1)} kg` })), btn(w ? 'Correct it' : 'Log weight', () => weigh(app))),
      t.logged ? btn(doc?.closed ? 'Day finished. See the report' : 'Finish the day', () => closeDay(app), doc?.closed ? 'wide' : 'wide blue') : null));
  }
  // A day still in progress shows what happens when the goal is eaten, so stopping early never looks like a win.
  const effect = (t, plan, open, cell) => {
    const most = plan.mode === 'lose' ? E.allow(plan, t.burn) : plan.goal + t.burn, v = open ? -(t.limit + t.burn - Math.max(t.eat, most)) / E.KCAL_PER_KG : t.kg, flat = Math.abs(v) < .004;
    if (!open && !t.logged) return cell('–', 'effect on weight'); if (flat) return cell('Steady', 'your weight holds');
    return cell(kg(v), v < 0 ? (open && t.eat < most ? 'lighter if you eat to your goal' : 'lighter, estimated') : 'heavier, estimated');
  };
  const row = (x, kind) => el('li.item', {}, el('button.main', { type: 'button', onclick: () => editRow(app, x, kind) }, el('b', { dir: 'auto', text: x.name }), el('small', { text: kind === 'meals' ? [x.qty ? qtyText(x.qty, x.unit) : '', x.g && !/^(g|ml)$/.test(unitName(x.unit)) ? `${num(x.g)} g` : '', x.src === 'ai' ? 'AI estimate' : ''].filter(Boolean).join(' · ') : [x.min ? `${num(x.min)} min` : '', x.steps ? `${num(x.steps)} steps` : '', x.km ? `${num(x.km, 1)} km` : ''].filter(Boolean).join(' · ') || timeText(x.at) })), el('span.k', { text: num(x.kcal) }), iconBtn('trash', `Delete ${x.name}`, () => app.remove(S.date, kind, x)));
  return { node: root, update, stop: () => azi.stop(), cheer: () => { azi.scene('flex', 'cross'); mood = 'flex'; } };
}

function editRow(app, x, kind) {
  const f = numBox('editkcal', x.kcal);
  const s = sheet({ title: x.name, body: [el('label.field', {}, el('span', { text: kind === 'meals' ? 'Calories (kcal)' : 'Calories burned (kcal)' }), f), x.src === 'ai' ? el('p.small.mut', { text: 'This number is an AI estimate. If you know a better one, change it.' }) : null], foot: [btn('Delete', () => { s.close(); app.remove(app.S.date, kind, x); }), btn('Save', async () => { const v = Math.max(0, Math.min(9000, Math.round(toNum(f.value) || 0))), r = x.kcal ? v / x.kcal : 1, k = q => Math.round((q || 0) * r * 10) / 10; await app.patch(app.S.date, { [kind]: { [x.id]: { ...x, kcal: v, ...(kind === 'meals' ? { p: k(x.p), c: k(x.c), f: k(x.f) } : {}) } } }); s.close(); }, 'pri')] });
}
export function weigh(app) {
  const { S } = app, now = app.person().kg, f = numBox('weightkg', S.days.get(S.date)?.w || now, { d: 1 });
  const s = sheet({ title: 'Body weight', body: [el('label.field', {}, el('span', { text: 'Weight in kg' }), f), el('p.small.mut', { text: 'Best in the morning, after the toilet and before breakfast. Once or twice a week is enough. A kilo or two up and down within a day is usually water.' })], foot: [btn('Save weight', async () => { const v = Math.round(toNum(f.value) * 10) / 10; if (!(v >= 25 && v <= 300)) return toast('Enter a weight between 25 and 300 kg.'); if (!(await app.setWeight(S.date, v))) return; s.close(); const pl = app.plan(E.iso()), r = pl.road; toast(r?.state === 'done' ? `You’re at ${num(r.kg, 1)} kg. Goal reached!` : r && r.state !== 'late' ? `Weight saved. At most ${num(pl.goal)} kcal a day now.` : 'Weight saved.'); }, 'pri')] });
}
export const portrait = scene => { const c = coach(scene); return { node: el('div.portrait', {}, c.node), stop: () => c.stop() }; };
export function closeDay(app) {
  const { S } = app, plan = app.plan(), doc = S.days.get(S.date), t = E.day({ ...doc, closed: true }, plan.limit), goal = plan.road?.state === 'on' ? goalText(plan.road, S.me.cal) : '', msg = closing({ name: S.me.name, t, plan, to: goal }), sum = ids => E.range(ids.map(d => (d === S.date ? { ...doc, date: d, closed: true } : { ...S.days.get(d), date: d })), plan.limit), wk = sum(E.weekOf(S.date, S.me.week)), mo = sum(E.monthOf(S.date, S.me.cal)), pic = portrait(msg.mood);
  const fact = (a, b) => el('div', {}, el('span', { text: a }), el('b', { text: b })), chg = v => (Math.abs(v) < .005 ? 'No change' : `${kg(v)} ${v < 0 ? 'down' : 'up'}`), days = r => `${num(r.counted)} logged ${r.counted === 1 ? 'day' : 'days'}`;
  if (!doc?.closed) app.patch(S.date, { closed: true });
  const s = sheet({ title: 'Day report', onclose: () => pic.stop(), body: [pic.node, el('p', { style: { 'font-weight': 600, 'font-size': '19px' }, text: msg.text }), el('div.facts', {}, fact('Eaten', `${num(t.eat)} kcal`), fact('Burned training', `${num(t.burn)} kcal`), fact('Your daily limit', `${num(t.limit)} kcal`), fact(t.net >= 0 ? 'Below what your body used' : 'Above what your body used', `${num(Math.abs(t.net))} kcal`)),
    plan.mode === 'teen' ? null : el('div', {}, el('h3', { text: 'Estimated change in weight' }), el('div.facts', { style: { 'margin-top': '10px' } }, fact('Today', chg(t.kg)), fact(`This week, from ${days(wk)}`, chg(wk.kg)), fact(`This month, from ${days(mo)}`, chg(mo.kg)), plan.road && plan.road.state !== 'done' ? fact(`To your goal of ${num(plan.road.kg, 1)} kg`, `${num(plan.road.left, 1)} kg to go`) : null)), plan.mode === 'teen' ? null : el('p.small.mut', { text: 'Based on 7,700 kcal per kilo of body fat. The scale can say something else for a few days because of water.' })], foot: [btn('Done', () => s.close(), 'pri')] });
}
