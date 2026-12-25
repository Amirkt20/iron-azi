// Everything that turns words, photos and list picks into diary entries.
import { el, put, num, icon, iconBtn, btn, stepper, sheet, toast, choices, numBox, toNum } from '../ui.js';
import * as E from '../core/engine.js';
import { photoPrompt, textPrompt, cleanItems } from '../core/ai.js';
import { SLOTS, slotOf, LOGGED, MOVED } from '../core/say.js';
import { amount } from '../core/names.js';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const foodRow = (food, qty, unit, g) => ({ kind: 'food', food, name: food.name, qty, unit, g });
const aiRow = x => ({ kind: 'ai', name: x.name, qty: 1, base: x, sure: x.sure });
const actRow = x => ({ kind: 'act', act: x.act, name: x.act.name, min: x.min || 30, guess: !x.min, km: x.km, steps: x.steps });
const calc = (r, p) => (r.kind === 'food' ? E.portion(r.food, r.g) : r.kind === 'ai' ? { kcal: Math.round(r.base.kcal * r.qty), p: +(r.base.p * r.qty).toFixed(1), c: +(r.base.c * r.qty).toFixed(1), f: +(r.base.f * r.qty).toFixed(1), g: Math.round(r.base.g * r.qty) } : { kcal: E.burned(r.act.met, r.min, p) });
const qstep = v => (v < 1 ? .25 : v < 3 ? .5 : 1);

/** The list where people check and fix what was understood, then save. */
export function review(app, rows, { title = 'Did I get this right?', unknown = [], note = '', done, raw = '' } = {}) {
  const { S } = app, p = app.person(), listBox = el('div'), total = el('div.sumline'), extra = el('div', { style: { display: 'grid', gap: '10px' } }); let slot = slotOf(), s;
  const sum = () => { const f = rows.filter(r => r.kind !== 'act').reduce((a, r) => a + calc(r, p).kcal, 0), b = rows.filter(r => r.kind === 'act').reduce((a, r) => a + calc(r, p).kcal, 0); put(total, el('span', { text: f && b ? 'Eaten / burned' : b ? 'Burned' : 'Total' }), el('b', { text: f && b ? `${num(f)} / ${num(b)}` : num(f || b) }), 'kcal'); };
  const draw = () => {
    put(listBox, rows.map(r => {
      const k = el('span'), upd = () => { k.textContent = `${num(calc(r, p).kcal)} kcal`; sum(); };
      const units = r.kind === 'food' ? [...r.food.s.map(x => x[0]).filter(u => u !== 'g'), ...(r.food.s.some(x => x[0] === r.unit) || r.unit === 'g' ? [] : [r.unit]), 'g'] : [], grams = u => (u === 'g' ? 1 : (r.food.s.find(x => x[0] === u) || [0, E.GENERIC[u] || 100])[1]);
      const ctl = r.kind === 'act' ? [stepper(r.min, { min: 1, max: 720, step: v => (v < 10 ? 1 : 5), label: 'Minutes', onchange: v => { r.min = v; r.guess = false; upd(); } }), el('span', { text: 'minutes' })]
        : r.kind === 'ai' ? [stepper(r.qty, { min: .25, max: 20, step: qstep, show: amount, onchange: v => { r.qty = v; upd(); } }), el('span.small.mut', { text: `× about ${num(r.base.g)} g` })]
          : [stepper(r.qty, { min: r.unit === 'g' ? 5 : .25, max: 5000, step: v => (r.unit === 'g' ? (v < 50 ? 5 : 10) : qstep(v)), show: r.unit === 'g' ? v => num(v) : amount, onchange: v => { r.qty = v; r.g = v * grams(r.unit); upd(); } }), el('select', { 'aria-label': 'Unit', onchange: e => { const u = e.target.value; if (u === 'g') r.qty = Math.round(r.g); else if (r.unit === 'g') r.qty = Math.max(.25, Math.round(r.g / grams(u) * 4) / 4); r.unit = u; r.g = r.qty * grams(u); draw(); } }, units.map(u => el('option', { value: u, selected: u === r.unit || null, text: u === 'g' ? 'grams' : `${u} (${num(grams(u), 1)} g)` })))];
      upd();
      return el('div.rev', {}, el('div.t', {}, el('b', { dir: 'auto', text: r.name }), k, iconBtn('x', `Remove ${r.name}`, () => { rows.splice(rows.indexOf(r), 1); draw(); })), el('div.ctl', {}, ctl), r.guess ? el('small.mut', { text: 'You didn’t say how long, so check the minutes.' }) : null, r.kind === 'ai' && r.sure < .5 ? el('small.mut', { text: 'I’m not very sure about this one.' }) : null, r.kind === 'act' && r.act.id === 'run' && r.min > 120 ? el('small.mut', { text: 'If you walked parts of it, “Run-walk intervals” gives a truer number.' }) : null, alts(r));
    }), rows.length ? null : el('div.empty', {}, el('span', { text: 'Nothing in the list.' }))); sum();
    if (s) s.node.querySelector('.save').disabled = !rows.length;
  };
  const alts = r => { // brand names and vague words get quick alternatives
    if (r.kind !== 'food' || !['subway', 'mcd', 'bk', 'kfc'].includes(r.food.cat)) return null; const o = S.foods.filter(f => f.cat === r.food.cat && f !== r.food).slice(0, 12); if (!o.length) return null;
    return el('div.chips', { role: 'group', 'aria-label': 'Did you mean one of these?' }, o.map(f => el('button.chip', { type: 'button', text: f.name.replace(/^(Subway|McDonald's|KFC|BK) /, '').replace(/^./, c => c.toUpperCase()), onclick: () => { const g = f.s.find(x => x[0] === r.unit) || f.s[0]; Object.assign(r, foodRow(f, r.qty, g[0], r.qty * g[1])); draw(); } })));
  };
  const ask = async () => { put(extra, el('p', { text: 'Working it out. This takes a few seconds…' })); try { const j = await askText(app, raw); if (!j.items.length) throw { code: 'empty' }; rows.splice(0, rows.length, ...rows.filter(r => r.kind === 'act'), ...j.items.map(x => match(app, x))); put(extra, j.note ? el('p.note', { text: j.note }) : null); draw(); } catch (e) { put(extra, el('p.note.warn', { text: aiError(e) }), manualBtn()); } };
  const manualBtn = () => btn('Enter the calories myself', () => { s.close(); manual(app, unknown[0] || raw); }, 'wide');
  if (unknown.length) put(extra, el('p.note', {}, 'I don’t know this one: ', el('b', { dir: 'auto', text: unknown.join(', ') })), S.store.ai ? btn('Estimate it with AI', ask, 'wide blue') : null, manualBtn());
  const meals = rows.some(r => r.kind !== 'act') || unknown.length;
  s = sheet({ title, body: [note ? el('p.note', { text: note }) : null, listBox, extra, meals ? el('div.field', {}, el('span', { text: 'Which meal?' }), choices(SLOTS, slot, v => { slot = v; }, 'chips')) : null, total], foot: [el('button.btn.pri.save', { type: 'button', text: 'Log it', onclick: async e => {
    e.target.disabled = true; const out = { meals: {}, acts: {} }; let n = 0;
    rows.forEach(r => { const id = uid() + n, c = calc(r, p), at = Date.now() + n++; if (r.kind === 'act') out.acts[id] = clean({ id, at, name: r.name, act: r.act.id, min: r.min, kcal: c.kcal, km: r.km, steps: r.steps }); else out.meals[id] = clean({ id, at, slot, name: r.name, food: r.food?.id, qty: r.kind === 'ai' ? null : Math.round(r.qty * 100) / 100, unit: r.kind === 'ai' ? null : r.unit, g: c.g, kcal: c.kcal, p: c.p, c: c.c, f: c.f, src: r.kind === 'ai' ? 'ai' : null }); });
    const patch = clean({ meals: Object.keys(out.meals).length ? out.meals : null, acts: Object.keys(out.acts).length ? out.acts : null });
    if (await app.patch(S.date, patch)) { done?.(); s.close(); app.view?.cheer?.(); const a = patch.meals ? LOGGED : MOVED; toast(a[Math.floor(Math.random() * a.length)], ['Undo', () => app.undo(S.date, patch)]); } else e.target.disabled = false;
  } })] });
  draw(); return s;
}
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
/** An AI answer that names a food we have data for uses our numbers with the AI's weight. */
const match = (app, x) => { const hit = E.search(app.S.ix, x.name, 1)[0], same = hit && E.norm(hit.name.replace(/\(.*?\)/g, '')).replace(/ /g, '') === E.norm(x.name).replace(/ /g, ''); return same && x.g > 0 ? foodRow(hit, x.g, 'g', x.g) : aiRow(x); };

export function reviewText(app, text, done) {
  const { S } = app, a = E.parseActs(text, app.person()), timed = a.items.filter(x => x.min), foods = E.parseFood(timed.length ? a.rest : text, S.ix), looksActive = a.items.length && !foods.items.length;
  const actWords = new Set(E.ACTS.flatMap(x => x.al).flatMap(x => x.split(' ')).concat('hour hours hr min mins minute minutes km mile miles step steps k did went do done played play ساعت دقیقه دیقه قدم کیلومتر کردم رفتم بازی ربع دویدم زدم'.split(' ').map(E.norm)));
  const rows = [...foods.items.map(i => foodRow(i.food, i.qty, i.unit, i.g)), ...(looksActive ? a.items : timed).map(actRow)];
  const unknown = foods.unknown.map(u => (a.items.length ? u.split(' ').filter(w => !actWords.has(w)).join(' ') : u)).filter(Boolean);
  return review(app, rows, { unknown, raw: text, done, title: rows.length ? 'Did I get this right?' : 'That’s a new one' });
}

/* ---------- photo ---------- */
async function shrink(file, max = 1280) { // also drops location data stored in the photo
  const u = URL.createObjectURL(file); try { const im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return await new Promise((r, j) => c.toBlob(b => (b ? r(b) : j({ code: 'image_rejected' })), 'image/jpeg', .85)); } catch { throw { code: 'image_rejected' }; } finally { URL.revokeObjectURL(u); }
}
export const aiError = e => ({ not_granted: 'AI access was not allowed. You can still type what you ate.', sampling_disabled: 'AI is switched off for this account.', images_unavailable: 'Photos can’t be sent from here. Type the name of the food instead.', image_rejected: 'That photo wouldn’t open. Try another JPG or PNG.', rate_limited: 'You’ve used up your AI allowance for now. Try again later, or type the food.', not_configured: 'AI isn’t set up on this server yet.', empty: 'I couldn’t find any food there. Type its name or enter the calories yourself.' }[e?.code] || 'No answer right now. Try again, or type the food.');
const askText = async (app, t) => { const ai = app.S.store.ai; return cleanItems(ai.text ? await ai.text(t) : await ai.ask(textPrompt(t))); };
export async function photoEntry(app, file) {
  const ai = app.S.store.ai, box = el('div.stack'), hint = el('input', { id: 'photohint', type: 'text', placeholder: 'For example: I only ate half' }), ctl = new AbortController(); let blob, url, s;
  const pic = () => el('img.shot', { src: url, alt: 'Your meal' });
  const go = async () => { put(box, pic(), el('p', { style: { 'text-align': 'center', 'font-weight': 600 }, text: 'Looking at your plate. This usually takes 10 to 40 seconds…' })); foot.hidden = true;
    try { const j = cleanItems(ai.photo ? await ai.photo(blob, hint.value, ctl.signal) : await ai.ask(photoPrompt(hint.value), [blob], ctl.signal)); if (!j.items.length) throw { code: 'empty', note: j.note }; s.close(); review(app, j.items.map(x => match(app, x)), { title: 'Here’s what I see', note: j.note || 'Amounts are estimates. Fix anything that was more or less.', raw: j.items.map(x => x.name).join(', ') }); }
    catch (e) { if (e?.code === 'cancelled' || ctl.signal.aborted) return; put(box, pic(), el('p.note.warn', { text: e.note || aiError(e) }), btn('Try again', go, 'wide blue'), btn('Enter it myself', () => { s.close(); manual(app, ''); }, 'wide')); } };
  const start = btn('Count the calories', go, 'pri', 'next'), foot = el('div', { style: { display: 'grid' } }, start); start.disabled = true; // until the photo is ready
  s = sheet({ title: 'Meal photo', onclose: () => { ctl.abort(); if (url) URL.revokeObjectURL(url); }, body: [box], foot: [foot] });
  try { blob = await shrink(file); } catch (e) { foot.hidden = true; return put(box, el('p.note.warn', { text: aiError(e) })); }
  url = URL.createObjectURL(blob); start.disabled = false; put(box, pic(), el('label.field', {}, el('span', { text: 'Anything the photo doesn’t show?' }), hint), el('p.small.mut', { text: 'The photo is sent to Claude only to estimate calories. It isn’t saved in your log.' }));
}

/* ---------- lists and manual ---------- */
export function pickFood(app, f) { const g = f.s[0]; return review(app, [foodRow(f, 1, g[0], g[1])], { title: 'How much?' }); }
export function manual(app, name = '') {
  const a = el('input', { id: 'mname', type: 'text', value: name, placeholder: 'For example: Mum’s apple cake' }), k = numBox('mkcal', null, { ph: 'For example: 350' }); let keep = true;
  const box = el('button.switch', { type: 'button', 'aria-pressed': 'true', onclick: () => { keep = !keep; box.setAttribute('aria-pressed', String(keep)); } }, el('i'), 'Keep it in My foods for next time');
  const s = sheet({ title: 'Your own food', body: [el('label.field', {}, el('span', { text: 'Name' }), a), el('label.field', {}, el('span', { text: 'Calories in one serving (kcal)' }), k), box, el('p.small.mut', { text: 'Look for kcal on the pack. If it’s given per 100 g, multiply by the weight you ate and divide by 100.' })], foot: [btn('Next', async () => {
    const nm = a.value.trim(), kc = Math.round(toNum(k.value)); if (!nm || !(kc > 0 && kc <= 9000)) return toast('Enter a name and the calories.');
    const food = { id: 'me' + uid(), name: nm.slice(0, 60), al: [], cat: 'mine', k: kc, p: 0, c: 0, f: 0, s: [['serving', 100]], src: 'me' }; if (keep) app.addFood(food); s.close(); review(app, [foodRow(food, 1, 'serving', 100)], { title: 'How much?' });
  }, 'pri')] }); if (!name) a.focus(); else k.focus();
}
export function openEntry(app, kind) {
  if (kind === 'act') {
    const q = el('input', { id: 'actq', type: 'search', placeholder: 'Running, swimming, cleaning…', 'aria-label': 'Search activities', oninput: () => draw() }), box = el('ul.list'), draw = () => put(box, E.searchActs(q.value, 60).map(a => el('li.item', {}, el('button.main', { type: 'button', style: { 'min-height': '44px' }, onclick: () => { s.close(); review(app, [actRow({ act: a, min: 30 })], { title: 'How long?' }); } }, el('b', { text: a.name }), el('small', { text: `${num(E.burned(a.met, 30, app.person()))} kcal in 30 min, for you` })), el('span'), icon('next'))));
    const s = sheet({ title: 'What did you do?', body: [q, box] }); draw(); return;
  }
  const t = el('input', { id: 'sheettext', type: 'text', placeholder: '2 skewers of koobideh and a coke', 'aria-label': 'What did you eat or do?' }), file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => { const f = e.target.files[0]; if (f) { s.close(); photoEntry(app, f); } } });
  const s = sheet({ title: 'Log food or activity', body: [el('form', { style: { display: 'grid', gap: '10px' }, onsubmit: e => { e.preventDefault(); const v = t.value.trim(); if (!v) return t.focus(); s.close(); reviewText(app, v); } }, t, el('button.btn.pri.wide', {}, 'Work it out')), app.S.store.ai && app.S.store.ai.images !== false ? btn('Take or pick a photo', () => file.click(), 'wide', 'cam') : null, btn('Pick from the food list', () => { s.close(); app.go('food'); }, 'wide', 'search'), btn('Add an activity', () => { s.close(); openEntry(app, 'act'); }, 'wide', 'flame'), btn('I know the calories', () => { s.close(); manual(app); }, 'wide', 'pen'), file] }); t.focus();
}
