// The arithmetic. Pure functions, no DOM: the browser, the API server and the tests all import this file.
// Sources: Mifflin-St Jeor 1990 (resting energy), Schofield 1985 (under 18), 2024 Adult Compendium of Physical
// Activities (MET values), 7,700 kcal per kg of body fat, NIH and CDC advice on a safe pace (0.5 to 0.9 kg a week).
// Needs that fall with the weight: the idea behind the NIH Body Weight Planner (Hall 2011), in its simplest form.

export const KCAL_PER_KG = 7700;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const round = (v, step = 1) => Math.round(v / step) * step;

/** Daily life without exercise. Exercise is always logged on top, so it is never counted twice. */
export const LEVELS = [
  { id: 'sit', f: 1.20, name: 'Mostly sitting', sub: 'Desk work, studying, driving' },
  { id: 'light', f: 1.35, name: 'Lightly active', sub: 'Housework, some walking' },
  { id: 'stand', f: 1.50, name: 'On my feet most of the day', sub: 'Shop, kitchen, bakery, nursing' },
  { id: 'heavy', f: 1.70, name: 'Physical, heavy work', sub: 'Warehouse, construction, farming' },
];
export const PACES = [{ id: 'soft', d: 250, name: 'Easy' }, { id: 'mid', d: 500, name: 'Steady' }, { id: 'fast', d: 700, name: 'Hard' }];
const levelF = id => (LEVELS.find(l => l.id === id) || LEVELS[1]).f;

export const bmi = p => p.kg / (p.cm / 100) ** 2;

/** Resting energy, kcal/day. */
export function bmr({ sex, kg, cm, age }) {
  if (age < 18) { // Schofield, weight only
    if (sex === 'f') return age < 10 ? 22.7 * kg + 499 : 12.2 * kg + 746;
    return age < 10 ? 22.7 * kg + 495 : 17.5 * kg + 651;
  }
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'f' ? -161 : 5);
}
/** The person's "limit": eat this much and weight stays where it is. */
export const maintenance = p => bmr(p) * levelF(p.level);

/** Extra kcal per minute an activity burns above what the daily limit already counts. */
export function netPerMin(met, p) { return Math.max(0, met * p.kg - maintenance(p) / 24) / 60; }

export const FLOOR = { f: 1200, m: 1500 }; // never suggest eating below this
export const minBmi = p => (p.age >= 65 ? 23 : 20); // no weight-loss goal below this body mass index

/** The biggest daily gap this app plans: about 1% of body weight a week, two thirds of that at a healthy weight and from 65,
    and never more than 1,000 kcal or 35% of the limit. */
export const maxGap = p => Math.min(1000, p.kg * .01 * KCAL_PER_KG / 7 * (bmi(p) < 25 || p.age >= 65 ? 2 / 3 : 1), maintenance(p) * .35);
/** The least to eat a day on the way down to `kg`. The stretch inside the healthy range counts from the start, so a plan that is fine today doesn't turn too fast halfway. */
const least = (p, kg) => { const at = w => maintenance({ ...p, kg: w }) - maxGap({ ...p, kg: w }), edge = 24.999 * (p.cm / 100) ** 2; return Math.max(at(p.kg), kg < edge && p.kg > edge ? at(edge) : 0); };

/* A lighter body needs less, so on the same food the loss slows down. With f = the daily-life factor and k = the part of
   resting energy that doesn't depend on weight, dw/dt = (kcal - f(10w + k)) / 7700, which can be solved exactly. */
const body = p => { const f = levelF(p.level); return { f, k: bmr(p) - 10 * p.kg, a: 10 * f / KCAL_PER_KG }; };
const settle = (b, kcal) => (kcal / b.f - b.k) / 10; // the weight at which this much food would hold you
/** Weight after n days of eating this much a day. */
export const weightAfter = (p, kcal, n) => { const b = body(p), w = settle(b, kcal); return w + (p.kg - w) * Math.exp(-b.a * n); };
/** The most someone can eat a day and still weigh `kg` after n days. */
export const kcalFor = (p, kg, n) => { const b = body(p), e = Math.exp(-b.a * n); return b.f * (10 * (kg - p.kg * e) / (1 - e) + b.k); };
/** Days until someone weighs `kg` on this much food a day. */
export const daysTo = (p, kg, kcal) => { const b = body(p), w = settle(b, kcal); return w >= kg ? Infinity : Math.log((p.kg - w) / (kg - w)) / b.a; };

/** The weight a goal is planned from: the average of the last week on the scale, because water alone can move one morning by a kilo. */
export function track(aim, days, on) {
  const w = [...days].filter(([d, v]) => v?.w && d >= aim.since && d <= on).sort(([x], [y]) => (x < y ? -1 : 1)); if (!w.length) return { kg: aim.from, at: aim.since };
  const at = w[w.length - 1][0], near = w.filter(([d]) => daysBetween(d, at) < 7); return { kg: near.reduce((s, [, v]) => s + v.w, 0) / near.length, at };
}

/** What the app may promise this person, and the numbers behind it.
    `goal` is the most to eat on a day without training. What training burns may be eaten on top (see `allow`), except for `need`:
    when the goal is already at the safe lower limit, that part of the gap has to come from training.
    A goal weight with a date (p.aim: kg, by, from, since) decides the numbers; without one the chosen pace does. */
export function plan(p) {
  const limit = round(maintenance(p), 10), b = bmi(p), out = { bmr: round(bmr(p), 10), limit, bmi: b, floor: FLOOR[p.sex] || 1200 }; out.minKg = Math.round(minBmi(p) * (p.cm / 100) ** 2 * 10) / 10;
  const aim = p.aim && p.goal !== 'keep' && p.aim.kg >= out.minKg - .06 ? p.aim : null, on = p.on || iso(), t = aim && (p.track || { kg: p.kg, at: on }), q = aim && { ...p, kg: t.kg };
  const mode = p.age < 18 ? 'teen' : p.care ? 'care' : b < 18.5 ? 'under' : p.goal === 'keep' || (!aim && b < minBmi(p) + 1) ? 'keep' : 'lose', perMin = netPerMin(4.5, p); // 4.5 MET: a mixed home circuit, rests included
  const hold = { ...out, mode, need: 0, deficit: 0, goal: limit, exKcal: 0, minutes: mode === 'teen' ? 60 : mode === 'under' || mode === 'care' ? 20 : 25, start: 15, weekly: 0, perMin };
  if (mode !== 'lose') return hold;
  /** Splits a daily gap: as much as possible by eating less, and what the safe lower limit doesn't allow by training. */
  const split = (gap, to10 = Math.floor) => {
    const goal = Math.min(limit, Math.max(out.floor, to10((limit - gap) / 10) * 10)), rest = goal > out.floor ? 0 : round(Math.max(0, gap - (limit - goal)), 5), byBurn = Math.max(rest, clamp(gap * .4, 100, 260));
    const minutes = clamp(rest ? Math.ceil(byBurn / perMin / 5) * 5 : round(byBurn / perMin, 5), 15, 60), exKcal = Math.round(minutes * perMin), need = Math.min(rest, exKcal), deficit = limit - goal + need;
    return { ...out, mode, goal, need, deficit, minutes, exKcal, start: Math.max(10, round(minutes * .5, 5)), weekly: deficit * 7 / KCAL_PER_KG, perMin };
  };
  const most = Math.max(0, limit - out.floor) + 60 * perMin, pace = () => split(Math.min((PACES.find(x => x.id === p.pace) || PACES[1]).d, b < 25 ? 300 : 9999, limit * .25, most));
  if (!aim) return pace();
  const left = Math.max(0, t.kg - aim.kg), days = daysBetween(on, aim.by), n = daysBetween(t.at, aim.by), road = { ...aim, now: t.kg, at: t.at, left, days };
  if (left < .05) return { ...hold, mode: 'keep', road: { ...road, state: 'done' } };
  if (days < 1) return { ...pace(), road: { ...road, state: 'late' } };
  const want = limit - kcalFor(q, aim.kg, n), top = Math.min(limit - least(q, aim.kg), Math.max(0, limit - out.floor) + 60 * netPerMin(4.5, { ...p, kg: aim.kg })); if (want <= top + 20) return { ...split(want), road: { ...road, state: 'on' } };
  const kcal = limit - top, d = daysTo(q, aim.kg, kcal), eta = Number.isFinite(d) ? addDays(t.at, Math.ceil(d) + 1) : null, slack = Math.min(3, daysBetween(aim.since, aim.by) * .04); // a rounded weigh-in in the last week isn't worth a warning
  if (eta && daysBetween(aim.by, eta) <= slack) return { ...split(top, Math.ceil), road: { ...road, state: 'on' } };
  return { ...split(top, Math.ceil), road: { ...road, state: 'fast', end: weightAfter(q, kcal, n), eta, flat: settle(body(q), kcal) } }; // too fast: the lowest safe number, where that leads, and where it would level off
}
/** The most to eat on a day with this much training. */
export const allow = (plan, burn = 0) => plan.goal + Math.max(0, burn - (plan.need || 0));
/** Where the plan someone started with puts them on a day. */
export function planned(p, date) {
  const a = p.aim, q = { ...p, kg: a.from, on: a.since, track: null }, s = plan(q), eat = s.road?.state === 'fast' ? s.goal - s.need : kcalFor(q, a.kg, Math.max(1, daysBetween(a.since, a.by)));
  return a.from <= a.kg ? a.kg : Math.max(a.kg, weightAfter(q, eat, Math.max(0, daysBetween(a.since, date))));
}

/* ---------- a day ---------- */
export const list = o => (Array.isArray(o) ? o : Object.values(o || {})).filter(Boolean).sort((a, b) => (a.at || 0) - (b.at || 0));
export function day(d, limit) {
  const meals = list(d?.meals), acts = list(d?.acts), sum = (a, k) => a.reduce((s, x) => s + (+x[k] || 0), 0);
  const eat = Math.round(sum(meals, 'kcal')), burn = Math.round(sum(acts, 'kcal')), L = d?.limit || limit;
  const net = L + burn - eat; // positive = below what keeps weight steady
  return { eat, burn, limit: L, net, diff: eat - L, kg: -net / KCAL_PER_KG, p: sum(meals, 'p'), c: sum(meals, 'c'), f: sum(meals, 'f'), minutes: Math.round(sum(acts, 'min')), meals, acts, logged: meals.length > 0, enough: eat >= L * .5 || !!d?.closed };
}
/** Adds days up. Days with nothing, or far too little, logged are left out so an empty diary never looks like weight loss. */
export function range(days, limit) {
  const all = days.map(d => ({ date: d.date, ...day(d, limit) })), on = all.filter(x => x.logged && x.enough);
  const s = k => on.reduce((a, x) => a + x[k], 0);
  return { days: all, counted: on.length, skipped: all.filter(x => x.logged && !x.enough).length, eat: s('eat'), burn: s('burn'), limit: s('limit'), diff: s('diff'), net: s('net'), kg: s('kg'), minutes: all.reduce((a, x) => a + x.minutes, 0), avg: on.length ? Math.round(s('eat') / on.length) : 0 };
}

/* ---------- dates: local calendar days as YYYY-MM-DD ---------- */
export const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const daysBetween = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 864e5); // noon to noon, so a clock change doesn't matter
export const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
export function weekOf(s, first = 6) { const d = fromIso(s), back = (d.getDay() - first + 7) % 7, a = addDays(s, -back); return Array.from({ length: 7 }, (_, i) => addDays(a, i)); }
const faDay = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
export const jalali = s => { const o = {}; for (const p of faDay.formatToParts(fromIso(s))) if (/^(year|month|day)$/.test(p.type)) o[p.type] = parseInt(p.value, 10); return o; };
export function monthOf(s, cal = 'g') {
  const same = cal === 'j' ? (a, b) => jalali(a).month === jalali(b).month : (a, b) => a.slice(0, 7) === b.slice(0, 7);
  let a = s; while (same(addDays(a, -1), s)) a = addDays(a, -1);
  const out = [a]; while (same(addDays(out[out.length - 1], 1), s)) out.push(addDays(out[out.length - 1], 1)); return out;
}

/* ---------- reading what people type: English, and Persian too ---------- */
const DIGITS = { '۰': 0, '۱': 1, '۲': 2, '۳': 3, '۴': 4, '۵': 5, '۶': 6, '۷': 7, '۸': 8, '۹': 9, '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
export function norm(s) {
  return String(s ?? '').toLowerCase().replace(/[۰-۹٠-٩]/g, c => DIGITS[c]).replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ةۀ]/g, 'ه').replace(/ؤ/g, 'و').replace(/[أإآٱ]/g, 'ا').replace(/ئ/g, 'ی')
    .replace(/[\u064B-\u0652\u0670\u0640ء]/g, '').replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(/(\d)[٫,.](\d)/g, '$1.$2').replace(/(\d+)\s+(\d)\/(\d)/g, (m, a, b, c) => +a + b / c).replace(/(\d)\/(\d)/g, (m, b, c) => b / c).replace(/½/g, ' 0.5 ').replace(/¼/g, ' 0.25 ').replace(/['’](?=[a-z]\b)/g, '').replace(/&/g, ' and ').replace(/[\u200c\u200f\u200e\u00a0_\-–/()«»"'’!?؟:]/g, ' ')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(\d)([^\d\s.])/g, '$1 $2').replace(/([^\d\s.])(\d)/g, '$1 $2').replace(/\s+/g, ' ').trim();
}
const NUM = { a: 1, an: 1, one: 1, single: 1, two: 2, couple: 2, pair: 2, double: 2, three: 3, few: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90, hundred: 100, half: .5, quarter: .25, een: 1, twee: 2, drie: 3,
  یک: 1, یه: 1, ی: 1, یدونه: 1, یدانه: 1, دو: 2, سه: 3, چهار: 4, چار: 4, پنج: 5, شش: 6, شیش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10, یازده: 11, دوازده: 12, سیزده: 13, چهارده: 14, پانزده: 15, پونزده: 15, شانزده: 16, هفده: 17, هجده: 18, نوزده: 19, بیست: 20, سی: 30, چهل: 40, پنجاه: 50, شصت: 60, هفتاد: 70, هشتاد: 80, نود: 90, صد: 100, دویست: 200, سیصد: 300, پانصد: 500, پونصد: 500, نیم: .5, نصف: .5, نصفه: .5, ربع: .25, دوتا: 2, سهتا: 3 };
const AND = new Set(['و', 'and']), ART = /^(a|an|of|the)$/;
/** Reads a number starting at token i; returns [value, tokensUsed] or null. Handles "two and a half", "half a", "یک و نیم" and "ده هزار". */
export function readNum(T, i) {
  const one = t => (t === undefined ? null : /^\d+(\.\d+)?$/.test(t) ? +t : Object.hasOwn(NUM, t) ? NUM[t] : null);
  let v = one(T[i]); if (v === null) return null; let n = 1; const thousand = () => { if (T[i + n] === 'هزار' || T[i + n] === 'thousand' || (T[i + n] === 'k' && /^step/.test(T[i + n + 1] || ''))) { v *= 1000; n++; } }; thousand();
  if (T[i] === 'a' && /^(half|quarter)$/.test(T[i + 1] || '')) { v = NUM[T[i + 1]]; n = 2; }
  if (v < 1) while (ART.test(T[i + n] || '')) n++; // "half a pizza"
  while (AND.has(T[i + n])) { // compound numbers
    const skip = T[i + n + 1] === 'a' && /^(half|quarter)$/.test(T[i + n + 2] || '') ? 1 : 0, w = one(T[i + n + 1 + skip]); if (w === null || !(w === .5 || w === .25 || (v >= 20 && w < 10) || (v >= 100 && w < 100)) || /^\d/.test(T[i + n + 1])) break;
    v += w; n += 2 + skip; thousand();
  }
  return [v, n];
}
const UNITS = [ // serving name -> how people say it
  ['tsp', 'teaspoon', 'teaspoons', 'قاشق چایخوری', 'قاشق چای خوری', 'قاشق مرباخوری', 'theelepel'], ['tbsp', 'tablespoon', 'tablespoons', 'spoon', 'spoons', 'قاشق غذاخوری', 'قاشق غذا خوری', 'قاشق سوپخوری', 'قاشق', 'eetlepel'], ['serving spoon', 'serving spoons', 'large spoon', 'کفگیر'],
  ['palm size piece', 'کف دست'], ['piece', 'pieces', 'pc', 'pcs', 'x', 'تا', 'عدد', 'دونه', 'دانه', 'تکه', 'تیکه', 'stuk', 'stuks'], ['serving', 'servings', 'portion', 'portions', 'پرس', 'پورس', 'portie'], ['plate', 'plates', 'بشقاب', 'bord'], ['small bowl', 'پیاله'], ['bowl', 'bowls', 'کاسه', 'kom'],
  ['tea glass', 'استکان', 'استکون'], ['glass', 'glasses', 'لیوان', 'glas'], ['cup', 'cups', 'mug', 'mugs', 'فنجان', 'فنجون', 'kop'], ['slice', 'slices', 'برش', 'اسلایس', 'plak', 'plakje'], ['skewer', 'skewers', 'سیخ', 'spies'], ['handful', 'handfuls', 'hand', 'مشت'], ['cube', 'cubes', 'حبه'], ['clove', 'cloves'],
  ['pack', 'packs', 'packet', 'packets', 'bag', 'bags', 'بسته', 'zak', 'zakje'], ['can', 'cans', 'tin', 'tins', 'قوطی', 'blikje'], ['bottle', 'bottles', 'بطری', 'fles'], ['ladle', 'ladles', 'ملاقه'], ['wedge', 'wedges', 'قاچ'], ['scoop', 'scoops', 'اسکوپ', 'bol'], ['sheet', 'sheets', 'ورق', 'ورقه'], ['shot', 'shots', 'شات'], ['sachet', 'sachets', 'ساشه'], ['bunch', 'خوشه'], ['ring', 'rings', 'حلقه'], ['row', 'rows', 'ردیف'], ['small wrap', 'لقمه'], ['fillet', 'fillets', 'فیله'], ['medium box', 'ظرف'], ['whole bread', 'whole loaf', 'loaf', 'نان کامل'], ['small', 'کوچک'], ['medium', 'متوسط'], ['large', 'big', 'بزرگ'],
  ['g', 'gr', 'gram', 'grams', 'گرم', 'گ'], ['kg', 'kilo', 'kilos', 'کیلو', 'کیلوگرم'], ['ml', 'cc', 'میل', 'سی سی', 'سیسی', 'میلی لیتر', 'میلی'], ['l', 'liter', 'liters', 'litre', 'litres', 'لیتر'],
].map(([u, ...f]) => [...new Set([u, ...f])].map(x => [norm(x).split(' '), u === 'palm size piece' ? 'palm-size piece' : u])).flat().sort((a, b) => b[0].length - a[0].length);
const readUnit = (T, i) => { for (const [w, u] of UNITS) if (w.every((x, k) => T[i + k] === x)) return [u, w.length]; return null; };
export const GENERIC = { tbsp: 15, tsp: 5, 'palm-size piece': 30, glass: 220, cup: 200, 'tea glass': 120, bowl: 320, 'small bowl': 180, plate: 350, slice: 60, handful: 30, can: 330, bottle: 500, pack: 60, ladle: 130, 'serving spoon': 80, scoop: 55, shot: 40 };

/** Grams for a quantity of a food in a spoken unit. */
export function toGrams(food, qty, unit) {
  const s = food.s || [['piece', 100]], has = u => s.find(x => x[0] === u);
  if (unit === 'g' || unit === 'ml') return { unit: 'g', qty, g: qty }; if (unit === 'kg' || unit === 'l') return { unit: 'g', qty: qty * 1000, g: qty * 1000 };
  let hit = unit && unit !== 'piece' ? has(unit) : null;
  if (!hit && unit === 'plate') hit = has('serving'); if (!hit && unit === 'serving') hit = has('plate') || has('bowl') || has('small bowl'); if (!hit && unit === 'bowl') hit = has('small bowl'); if (!hit && unit === 'cup') hit = has('glass') || has('tea glass'); if (!hit && (unit === 'glass' || unit === 'tea glass')) hit = has('cup');
  const k = { small: .7, medium: 1, large: 1.35 }[unit]; if (!hit && k) { const b = has('piece') || has('serving') || s[0]; return { unit: b[0], qty: qty * k, g: Math.round(qty * k * b[1]) }; } // "a large pizza"
  if (!hit && unit && unit !== 'piece' && GENERIC[unit] && food.cat !== 'subway') return { unit, qty, g: Math.round(qty * GENERIC[unit]) };
  if (!hit) hit = has('piece') || s[0]; // "two pizzas" means whole ones
  return { unit: hit[0], qty, g: Math.round(qty * hit[1] * 10) / 10 };
}
/** What someone most likely means when they name a food without an amount: "strawberries" is a bowl, not one berry. */
const usual = food => (food.s?.[0]?.[0] !== 'piece' ? food.s?.[0]?.[0] || null : null);
export const portion = (food, g) => { const k = g / 100, r = v => (v == null ? 0 : Math.round(v * k * 10) / 10); return { kcal: Math.round(food.k * k), p: r(food.p), c: r(food.c), f: r(food.f), g: Math.round(g) }; };

/* ---------- searching foods ---------- */
const one = t => (t === 'pies' ? 'pie' : /^[a-z]{4,}$/.test(t) ? t.replace(/ies?$/, 'y').replace(/(o|ch|sh|x|ss)es$/, '$1').replace(/([^s])s$/, '$1') : t.length > 2 ? t.replace(/ون$/, 'ان') : t); // plural and spoken forms count as the plain word
const squash = s => norm(s).split(' ').map(one).join('');
export function indexFoods(foods) {
  const exact = new Map(), rows = foods.map(f => {
    const plain = f.name.replace(/\(.*?\)/g, ''), names = [...new Set([plain, ...plain.split('/'), ...(f.al || [])].map(norm).filter(Boolean))];
    names.forEach((n, i) => { const k = squash(n), old = exact.get(k); if (!old || i < old.i) exact.set(k, { f, i }); });
    return { f, names };
  });
  return { exact, rows, byId: new Map(foods.map(f => [f.id, f])) };
}
const near = (a, b) => { // small edit distance for typos
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false; let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; } } return e + (a.length - i) + (b.length - j) <= 1;
};
export function search(ix, q, n = 12) {
  const Q = norm(q), T = Q.split(' ').filter(Boolean); if (!T.length) return [];
  const sq = squash(q), out = [];
  for (const r of ix.rows) {
    let best = 0;
    r.names.forEach((nm, i) => {
      const w = nm.split(' ');
      let s = squash(nm) === sq ? 100 : 0;
      if (!s) { let hit = 0; for (const t of T) { const k = w.some(x => one(x) === one(t)) ? 1 : w.some(x => x.startsWith(t)) ? .8 : t.length > 2 && nm.includes(t) ? .5 : w.some(x => near(x, t)) ? .55 : 0; hit += k; } if (hit) s = 70 * hit / T.length - Math.max(0, w.length - T.length) * 4; if (hit && hit < T.length * .5) s = 0; }
      if (s - i * .6 > best) best = s - i * .6;
    });
    if (best > 12) out.push([best, r.f]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
}
const BRANDS = new Set(['subway', 'mcd', 'bk', 'kfc']), BRAND_WORD = { subway: 'subway', mcdonald: 'mcd', burgerking: 'bk', kfc: 'kfc' }, BREAD = /^(sandwich|sandwiches|ساندویچ)$/;
const TIMED = /^(ساعت|دقیقه|دیقه|کیلومتر|قدم|گام|hours?|hrs?|h|mins?|minutes?|uur|minuten|minuut|km|kms|kilometers?|kilometres?|miles?|mi|steps?|stappen)$/; // a number before one of these belongs to an activity, not to food
const SKIP = new Set('nothing i we my me our ate eat eaten had have having drank drink took got bought for breakfast lunch dinner snack supper and with plus also then some the of at on in from this that today yesterday morning noon afternoon evening night tonight just about around was were sandwich sandwiches meal plain small medium large big a an امروز دیروز صبح ظهر عصر شب دیشب من ما خوردم خوردیم خورده بودم نوشیدم صبحانه صبحونه ناهار نهار شام میان وعده میانوعده برای یک یه با از هم به همراه همراه بعد بعدش و تا بود داشتم زدم ساندویچ ik heb gegeten met en'.split(' ').map(norm));

/** "I had three Subway sandwiches and a coke" -> items with grams and kcal, plus the words it did not understand. */
export function parseFood(text, ix) {
  const T = norm(text).replace(/[،,;؛+\n.]+(?!\d)/g, ' | ').split(' ').filter(Boolean), items = [], unknown = [], used = new Array(T.length).fill(false);
  const found = [];
  for (let i = 0; i < T.length; i++) { // longest alias match first
    if (T[i] === '|') continue; let hit = null;
    for (let n = Math.min(7, T.length - i); n > 0; n--) { const seg = T.slice(i, i + n); if (seg.includes('|')) continue; if (n === 1 && (Object.hasOwn(NUM, T[i]) || /^[\d.]+$/.test(T[i]) || SKIP.has(T[i]) && T[i] !== 'ساندویچ')) continue; const e = ix.exact.get(squash(seg.join(' '))); if (e) { hit = { f: e.f, i, n }; break; } }
    if (!hit) continue;
    let end = i + hit.n; for (let k = i; k < end; k++) used[k] = true;
    if (BRANDS.has(hit.f.cat)) { // "ساب‌وی ۳۰ سانتی مرغ تریاکی"
      let stop = end; while (stop < T.length && T[stop] !== '|' && !AND.has(T[stop])) stop++;
      const rest = T.slice(end, stop).map((t, k) => [t, end + k]).filter(([t]) => !SKIP.has(t) && !Object.hasOwn(NUM, t) && !/^[\d.]+$/.test(t) && !/^(سانت|cm|inch)/.test(t)), alone = hit.f.id === 'subwayavg' ? 'subway' : BRAND_WORD[squash(T.slice(i, end).join(' '))]; let best = [0, null, []];
      if (alone) for (const r of ix.rows) if (r.f.cat === hit.f.cat && r.f !== hit.f) { const w = new Set(r.names.join(' ').split(' ').map(one)), ok = rest.filter(([t]) => w.has(one(t))); if (ok.length > best[0]) best = [ok.length, r.f, ok]; }
      if (best[1]) { hit.f = best[1]; best[2].forEach(([, k]) => { used[k] = true; }); hit.n = best[2][best[2].length - 1][1] - i + 1; } else if (alone) hit.brand = alone;
    }
    found.push(hit); i += hit.n - 1;
  }
  const clause = i => { let c = 0; for (let k = 0; k < i; k++) if (T[k] === '|') c++; return c; };
  for (const b of found.filter(h => h.brand)) { // "a big mac and fries from McDonald's": the shop's name is not a meal of its own
    const near = found.filter(h => h !== b && clause(h.i) === clause(b.i));
    for (const h of near) if (h.f.cat !== b.brand) { const said = T.slice(h.i, h.i + h.n).map(one), own = ix.rows.filter(r => r.f.cat === b.brand && said.every(t => r.names.some(n => n.split(' ').map(one).includes(t)))).sort((x, y) => x.names[0].length - y.names[0].length)[0]; if (own) h.f = own.f; }
    if (near.some(h => h.f.cat === b.brand)) found.splice(found.indexOf(b), 1);
    else if (b.brand === 'subway') { const fill = near.find(h => h.i + h.n === b.i && h.f.cat !== 'drink'); if (fill) found.splice(found.indexOf(fill), 1); } // "a meatball sub"
  }
  found.forEach((h, j) => {
    const lo = j ? found[j - 1].i + found[j - 1].n : 0, hi = j + 1 < found.length ? found[j + 1].i : T.length;
    let qty = null, unit = null;
    // before the food: "دو پرس قورمه سبزی"
    for (let k = h.i - 1; k >= lo && T[k] !== '|'; k--) {
      const u = readUnit(T, k); if (u && !unit && k + u[1] <= h.i && !used[k]) { unit = u[0]; for (let z = 0; z < u[1]; z++) used[k + z] = true; }
      for (let b = Math.max(lo, k - 3); b <= k; b++) { const r = readNum(T, b); if (r && b + r[1] - 1 === k && !used[k]) { qty = r[0]; for (let z = b; z <= k; z++) used[z] = true; break; } }
      if (qty !== null) break;
    }
    // after it: "کوبیده دو سیخ"
    if (qty === null) for (let k = h.i + h.n; k < hi && T[k] !== '|'; k++) {
      const r = readNum(T, k); if (!r || used[k]) continue; if (TIMED.test(T[k + r[1]] || '')) break; const u = readUnit(T, k + r[1]); const nextHasOwn = j + 1 < found.length && k + r[1] + (u ? u[1] : 0) >= found[j + 1].i;
      if (nextHasOwn) break; qty = r[0]; for (let z = 0; z < r[1]; z++) used[k + z] = true; if (u) { unit = u[0]; for (let z = 0; z < u[1]; z++) used[k + r[1] + z] = true; } break;
    }
    // sizes: "30 cm", "footlong", "6 inch"
    if (h.f.s.some(s => / cm$/.test(s[0]))) { for (let k = lo; k < hi; k++) if (/^(30|15|12|6|سی|پانزده)$/.test(T[k]) && /^(سانت|cm|inch)/.test(T[k + 1] || '')) { const big = /^(30|12|سی)$/.test(T[k]); used[k] = used[k + 1] = true; unit = big ? '30 cm' : '15 cm'; if (qty === +T[k] || qty === 30 || qty === 15) qty = null; for (let b = lo; b < k; b++) { const r = readNum(T, b); if (r && b + r[1] <= k) { qty = r[0]; for (let z = 0; z < r[1]; z++) used[b + z] = true; } } } if (/foot ?long|بزرگ/.test(T.slice(lo, hi).join(' '))) { unit = '30 cm'; for (let k = lo; k < hi; k++) if (/^(foot|long|footlong)s?$/.test(T[k])) used[k] = true; } }
    if (qty === null && !unit) unit = usual(h.f);
    const s = toGrams(h.f, qty ?? 1, unit); items.push({ food: h.f, qty: s.qty, unit: s.unit, ...portion(h.f, s.g), said: qty !== null });
    const bread = ix.byId.get('whitebread'); // "turkey sandwich": the filling is listed, so add two slices of bread
    if (bread && !BRANDS.has(h.f.cat) && !/^(bread|fast|dutch)$/.test(h.f.cat) && !/sandwich/i.test(h.f.name) && (BREAD.test(T[h.i + h.n] || '') || BREAD.test(T[h.i - 1] || ''))) { const n = 2 * Math.max(1, Math.round(unit && unit !== 'piece' ? 1 : qty ?? 1)), b = toGrams(bread, n, 'slice'); items.push({ food: bread, qty: b.qty, unit: b.unit, ...portion(bread, b.g), said: false }); }
  });
  let run = []; const flush = () => { const w = run.filter(t => !SKIP.has(t) && !Object.hasOwn(NUM, t) && !/^[\d.]+$/.test(t) && !readUnit([t], 0) && t.length > 1); if (w.length) unknown.push(w.join(' ')); run = []; };
  T.forEach((t, i) => { if (t === '|' || used[i] || AND.has(t)) flush(); else run.push(t); }); flush();
  return { items, unknown };
}

/* ---------- activities (MET values: 2024 Adult Compendium, code in the last field) ---------- */
export const ACTS = [
  ['walk', 'Walking', 3.8, 'پیاده‌روی معمولی,پیاده روی,پیادهروی,راه رفتم,راه رفتن,قدم زدم,قدم زدن,پیاده رفتم,پیاده,walk,walking,wandelen,gewandeld,walked,went for a walk,strolled', 4.9, '17190'],
  ['walkfast', 'Brisk walking', 4.8, 'پیاده‌روی تند,پیاده روی تند,پیاده روی سریع,تند راه رفتم,brisk walk,fast walk,walked fast,power walk,power walking', 6, '17200'],
  ['walkslow', 'Easy stroll', 3.0, 'پیاده‌روی آرام,پیاده روی اروم,پیاده روی ارام,اروم راه رفتم,پارک رفتم,slow walk,walked slowly,stroll', 4, '17170'],
  ['jogwalk', 'Run-walk intervals', 6.0, 'دو و راه رفتن نوبتی,دو و راه رفتن,دویدن و راه رفتن,دویدم و راه رفتم,run walk,jog and walk', 6.5, '12010'],
  ['run', 'Running (easy pace)', 7.5, 'دویدن (سرعت راحت),دویدم,دویدن,دوییدم,دوویدم,دو,جاگینگ,run,running,ran,jogging,hardlopen,hardgelopen,runned,jog,jogged,running,went for a run', 8, '12020'],
  ['runfast', 'Fast running (10 km/h)', 9.3, 'دویدن تند (۱۰ کیلومتر در ساعت),دویدن تند,تند دویدم,سریع دویدم,run fast,ran fast,fast run,sprint,sprints,sprinting', 10, '12050'],
  ['treadmill', 'Treadmill', 6.5, 'تردمیل,تردمیل,treadmill,loopband', 6.6, '12028'],
  ['bike', 'Cycling', 6.8, 'دوچرخه‌سواری معمولی,دوچرخه,دوچرخه سواری,دوچرخه زدم,رکاب زدم,bike,cycling,fietsen,gefietst,biked,cycled,rode my bike,bicycle,ride', 17, '01020'],
  ['bikeslow', 'Easy cycling', 4.0, 'دوچرخه‌سواری آرام,دوچرخه اروم,دوچرخه سواری ارام,دوچرخه سواری اروم,slow cycling', 14, '01010'],
  ['ebike', 'E-bike', 4.0, 'دوچرخهٔ برقی,دوچرخه برقی,ebike,e bike,electric bike', 20, '01088'],
  ['bikestat', 'Stationary bike', 6.8, 'دوچرخهٔ ثابت,دوچرخه ثابت,اسپینینگ,spinning,hometrainer,exercise bike,spin class,stationary bike', 0, '01200'],
  ['elliptical', 'Elliptical', 5.0, 'الپتیکال / اسکی فضایی,الپتیکال,اسکی فضایی,crosstrainer,cross trainer', 0, '02048'],
  ['rope', 'Jump rope', 8.3, 'طناب زدن,طناب,طناب زدم,طناب زدن,طناب بازی,jump rope,touwtjespringen,rope,skipping,rope jumping,jumped rope,skipping rope', 0, '15552'],
  ['aerobic', 'Aerobics', 7.3, 'ایروبیک,ایروبیک,ایروبیک کار کردم,aerobic,aerobics class', 0, '02000'],
  ['zumba', 'Zumba', 6.5, 'زومبا,زومبا,zumba', 0, '02310'],
  ['dancep', 'Dancing', 4.5, 'رقص,رقص,رقصیدم,رقصیدن,dance,dancing,dansen,danced', 0, '03025'],
  ['gym', 'Weight training', 3.5, 'بدنسازی / کار با وزنه,بدنسازی,باشگاه,وزنه,وزنه زدم,دمبل,دمبل زدم,ورزش با دمبل,gym,weights,fitness,sportschool,krachttraining,lifted weights,lifting,weight lifting,weightlifting,dumbbells,trained,strength training,bodybuilding,the gym,resistance training', 0, '02054'],
  ['gymhard', 'Heavy lifting', 6.0, 'بدنسازی سنگین,بدنسازی سنگین,پاورلیفتینگ,وزنه سنگین,powerlifting,heavy weights,heavy weight training', 0, '02050'],
  ['circuit', 'Home circuit workout', 6.0, 'ورزش خانگی دایره‌ای,ورزش خونگی,ورزش خانگی,ورزش در خانه,ورزش کردم,ورزش,کراس فیت,کراسفیت,circuit,workout,home workout,worked out,working out,exercise,exercised,crossfit,circuit training,training', 0, '02032'],
  ['hiit', 'HIIT', 7.0, 'HIIT / تمرین شدید تناوبی,hiit,اینتروال,تاباتا,تمرین تناوبی,intervals,interval training,tabata', 0, '02210'],
  ['yoga', 'Yoga & stretching', 2.3, 'یوگا,یوگا,yoga,کشش,کششی,حرکات کششی,stretching,stretched,stretch', 0, '02175'],
  ['pilates', 'Pilates', 2.8, 'پیلاتس,پیلاتس,pilates', 0, '02105'],
  ['swim', 'Swimming', 6.0, 'شنا (استخر),شنا,شنا کردم,استخر,swim,swimming,zwemmen,gezwommen,swam,pool', 2, '18310'],
  ['swimfast', 'Fast swimming', 9.8, 'شنای تند,شنای تند,شنا سریع,swam fast', 3, '18230'],
  ['football', 'Football (casual)', 7.0, 'فوتبال دوستانه,فوتبال,فوتبال بازی کردم,football,soccer,voetbal,voetballen,played football,played soccer', 0, '15610'],
  ['futsal', 'Futsal', 7.8, 'فوتسال,فوتسال,سالنی,futsal,indoor football', 0, '15195'],
  ['basket', 'Basketball', 7.5, 'بسکتبال,بسکتبال,basketball,played basketball', 0, '15055'],
  ['volley', 'Volleyball', 4.0, 'والیبال,والیبال,volleyball,played volleyball', 0, '15710'],
  ['tennis', 'Tennis / padel', 6.8, 'تنیس,تنیس,پدل,tennis,padel,played tennis,played padel', 0, '15675'],
  ['pingpong', 'Table tennis', 4.0, 'پینگ‌پنگ,پینگ پنگ,تنیس روی میز,پینگ پونگ,table tennis,ping pong,pingpong', 0, '15660'],
  ['badminton', 'Badminton', 5.5, 'بدمینتون,بدمینتون,badminton,played badminton', 0, '15030'],
  ['boxbag', 'Boxing / heavy bag', 5.8, 'بوکس / کیسه‌بوکس,بوکس,کیسه بوکس,boxing,punching bag,heavy bag,kickboxing', 0, '15110'],
  ['martial', 'Martial arts', 5.3, 'رزمی (تکواندو، کاراته),تکواندو,کاراته,جودو,رزمی,کیک بوکسینگ,karate,taekwondo,judo,mma,bjj,jiu jitsu', 0, '15425'],
  ['skate', 'Skating', 7.0, 'اسکیت,اسکیت,skating,schaatsen,skaten,skated,ice skating,roller skating', 0, '15590'],
  ['ski', 'Skiing', 6.3, 'اسکی,اسکی,skiing,ski,skied,snowboarding', 0, '19160'],
  ['climb', 'Climbing', 5.8, 'سنگ‌نوردی,سنگ نوردی,سنگنوردی,climbing,boulderen,climbed,bouldering', 0, '15537'],
  ['hike', 'Hiking', 6.0, 'کوه‌پیمایی,کوه,کوهنوردی,کوه پیمایی,کوه رفتم,hiking,hiked,hike,mountain hike', 3.5, '17080'],
  ['stairs', 'Climbing stairs', 4.5, 'بالا رفتن از پله,پله,پله رفتم,پله بالا رفتم,stairs,trap,stair climber,climbed stairs', 0, '17133'],
  ['hula', 'Hula hoop', 5.8, 'هولاهوپ,هولاهوپ,حلقه,hula hoop', 0, '02230'],
  ['trampoline', 'Trampoline', 6.3, 'ترامپولین,ترامپولین,trampoline', 0, '15700'],
  ['clean', 'House cleaning', 3.3, 'نظافت خانه,نظافت,خونه تکونی,خانه تکانی,تمیزکاری,جاروبرقی,جارو,جارو زدم,تی کشیدم,تمیز کردم,schoonmaken,cleaning,cleaned,housework,vacuuming,vacuumed,mopping', 0, '05030'],
  ['garden', 'Gardening', 3.8, 'باغبانی,باغبانی,باغبونی,باغچه,gardening,tuinieren,gardened', 0, '08245'],
  ['kids', 'Playing with kids', 3.5, 'بازی با بچه‌ها,بازی با بچه,بازی با بچه ها,بچه داری,playing with kids,played with my kids,played with the kids', 0, '05175'],
  ['moving', 'Moving house / carrying', 5.8, 'اسباب‌کشی / جابه‌جا کردن وسایل,اسباب کشی,اثاث کشی,باربری,moving,moving house,moved house,carrying boxes', 0, '05120'],
].map(([id, name, met, al, kmh, code]) => ({ id, name, met, kmh, code, al: [...new Set([name.replace(/\(.*?\)/g, ''), ...al.split(',')].map(norm).filter(Boolean))] }));

export const actById = id => ACTS.find(a => a.id === id);
export function searchActs(q, n = 8) { const Q = norm(q); if (!Q) return ACTS.slice(0, n); const s = squash(q); return ACTS.map(a => [Math.max(...a.al.map(x => (squash(x) === s ? 3 : squash(x).startsWith(s) ? 2 : x.includes(Q) ? 1 : 0))), a]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]); }

export const burned = (met, min, p) => Math.round(netPerMin(met, p) * min);
export const STEP_PER_MIN = 105;
/** "ran 3 hours and jumped rope for 30 min" -> activities with minutes and kcal. */
export function parseActs(text, p) {
  const T = norm(text).replace(/[،,;؛+\n.]+(?!\d)/g, ' | ').split(' ').filter(Boolean), found = [], items = [];
  const ix = new Map(); ACTS.forEach(a => a.al.forEach(x => { const k = squash(x); if (!ix.has(k)) ix.set(k, a); }));
  for (let i = 0; i < T.length; i++) for (let n = Math.min(5, T.length - i); n > 0; n--) {
    if (n === 1 && T[i] === 'دو') { const r = T[i + 1]; if (/^(ساعت|دقیقه|کیلومتر|هزار|تا|ربع)/.test(r || '')) continue; if (T.slice(i + 1).some(t => /دوید|زدم|رفتم|کردم/.test(t))) continue; }
    const a = ix.get(squash(T.slice(i, i + n).join(' '))); if (a && !T.slice(i, i + n).includes('|')) { const l = found[found.length - 1]; if (!l || l.a !== a || T.slice(l.i, i).some(t => t === '|' || AND.has(t))) found.push({ a, i, n }); i += n - 1; break; }
  }
  const HOUR = /^(ساعت|hour|hours|hr|hrs|uur|h)$/, MIN = /^(دقیقه|دیقه|دقیقهای|min|mins|minute|minutes|minuten|minuut|m)$/, amounts = []; // every duration, distance or step count with its position
  const extra = i => { // "... and a half", "... 20 minutes" after the hours
    const w = AND.has(T[i]) ? 1 : 0, q = readNum(T, i + w); if (!q) return [0, 0]; const u = T[i + w + q[1]] || '';
    if (w && (q[0] === .5 || q[0] === .25) && !HOUR.test(u) && !MIN.test(u)) return [q[0] * 60, w + q[1]];
    return MIN.test(u) && q[0] < 60 ? [q[0], w + q[1] + 1] : !w && /^\d+$/.test(T[i]) && T[i - 1] === 'h' && q[0] < 60 ? [q[0], q[1]] : [0, 0]; // "1h30"
  };
  for (let i = 0; i < T.length; i++) {
    let r = readNum(T, i); if (!r) { if (HOUR.test(T[i]) && T[i] !== 'h') r = [1, 0]; else continue; } // "for hours" is read as one
    let v = r[0], e = i + r[1] + 1, m = null, km = null, st = null; const u = T[i + r[1]] || '';
    if (HOUR.test(u)) { const x = extra(e); m = v * 60 + x[0]; e += x[1]; }
    else if (MIN.test(u)) m = v;
    else if (/^(کیلومتر|کیلو|km|kms|kilometer|kilometers|kilometre|kilometres)$/.test(u) || (u === 'k' && v < 100)) km = v; else if (/^(mile|miles|mi)$/.test(u)) km = v * 1.609;
    else if (/^(قدم|گام|steps|step|stappen)$/.test(u)) st = v;
    else if (v === .25 && r[1] === 1) { m = 15; e = i + 1; } else if (u === 'ربع') m = v * 15;
    if (m || km || st) { amounts.push({ i, e, m, km, st }); i = e - 1; }
  }
  const take = new Set(), spent = new Set(), spend = (i, e) => { for (let k = i; k < e; k++) spent.add(k); };
  const add = (a, x) => { let min = x.m; if (x.km) min = x.km / (a.kmh || 5) * 60; if (x.st) min = x.st / STEP_PER_MIN; min = Math.round(min); items.push({ act: a, min, kcal: burned(a.met, min, p), km: x.km, steps: x.st }); };
  found.forEach(h => { // nearest unused amount
    const c = amounts.map((x, k) => [Math.abs(x.i - h.i) + (T.slice(Math.min(x.i, h.i), Math.max(x.i, h.i)).includes('|') ? 20 : 0), k]).filter(y => !take.has(y[1]) && !(amounts[y[1]].st && !/^walk/.test(h.a.id))).sort((a, b) => a[0] - b[0])[0];
    if (c) { take.add(c[1]); add(h.a, amounts[c[1]]); spend(h.i, h.i + h.n); spend(amounts[c[1]].i, amounts[c[1]].e); } else items.push({ act: h.a, min: null, kcal: 0 });
  });
  amounts.forEach((x, k) => { if (!take.has(k) && x.st) { add(actById('walk'), x); spend(x.i, x.e); } });
  const timed = items.some(x => x.min), seen = new Set(), out = items.filter(x => { if (!x.min && ((timed && (T.includes('یا') || T.includes('or'))) || seen.has(x.act.id))) return false; seen.add(x.act.id); return true; });
  return { items: out, unknown: !out.length && T.length > 0, rest: T.map((t, i) => (spent.has(i) || t === '|' ? ',' : t)).join(' ') }; // rest: the words that were not about activities
}

/* ---------- a workout for today ---------- */
export const exMin = (x, p, min) => Math.round(netPerMin(x.met, p) * min);
/** Builds a balanced list of moves for the wanted minutes: 40 s of work, 20 s of rest, areas alternating. */
export function buildWorkout(all, { minutes, gear = 'mix', level = 1, low = false, seed = 1 }) {
  let s = seed * 9973 + 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const ok = all.filter(x => x.level <= level + 1 && (!low || x.impact === 'low') && (gear === 'mix' || x.group === gear));
  const by = t => ok.filter(x => x.type === t).map(x => [rnd() + (x.level > level ? .5 : 0), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const pool = { cardio: by('cardio'), legs: by('legs'), upper: by('upper'), core: by('core') };
  const order = ['cardio', 'legs', 'cardio', 'upper', 'cardio', 'core'], n = Math.max(6, Math.round(minutes)), uniq = Math.min(ok.length, clamp(Math.round(n / 2.2), 6, 12)), round1 = [];
  for (let i = 0; round1.length < uniq && i < 80; i++) { const k = order[i % 6], q = pool[k].length ? pool[k] : k === 'cardio' ? pool.legs : pool[k]; if (q.length) round1.push(q.shift()); }
  const out = []; while (out.length < n && round1.length) out.push(round1[out.length % round1.length]);
  return out.map(x => ({ id: x.id, work: 40, rest: 20 }));
}
/** Compendium MET values are averages over a bout with its short pauses, so a 40/20 round counts as one minute. */
export const workoutKcal = (set, all, p) => Math.round(set.reduce((a, s) => a + netPerMin(all.find(x => x.id === s.id).met, p) * (s.work + s.rest) / 60, 0));
