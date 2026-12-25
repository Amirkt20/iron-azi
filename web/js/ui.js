import { fix, isAzi, AZI } from './coach/look.js';
// Small DOM kit. Text always goes in as text nodes, so names, notes and AI answers can never become markup.
export function el(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), n = document.createElement(name || 'div'); if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') n.className += (n.className ? ' ' : '') + v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) n.style.setProperty(a, b);
    else if (k === 'value') n.value = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v);
  }
  add(n, kids); return n;
}
export function add(n, kids) { for (const k of [kids].flat(9)) if (k !== null && k !== undefined && k !== false) n.append(k instanceof Node ? k : document.createTextNode(String(k))); return n; }
export const put = (n, ...kids) => { n.replaceChildren(); return add(n, kids); };
export const $ = (s, r = document) => r.querySelector(s);

/* numbers and dates */
export const num = (n, d = 0) => (Math.abs(n) < 5e-9 ? 0 : +n).toLocaleString('en-US', { maximumFractionDigits: d });
export const kg = n => { const a = Math.abs(n); return a < .9995 ? `${num(Math.round(a * 1000 / 10) * 10)} g` : `${num(a, a < 10 ? 2 : 1)} kg`; };
/** Number boxes take Persian, Arabic and Latin digits; type="number" silently drops the Persian ones on many phones. */
export const toNum = s => { const t = String(s ?? '').replace(/[۰-۹]/g, c => c.charCodeAt(0) - 1776).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/[٫,،/]/g, '.').replace(/[^\d.]/g, ''); return t && Number.isFinite(+t) ? +t : NaN; };
export const numBox = (id, value, { ph, d = 0, oninput } = {}) => el('input', { id, type: 'text', inputmode: d ? 'decimal' : 'numeric', autocomplete: 'off', maxlength: 7, placeholder: ph, oninput, value: value || value === 0 ? (+value).toLocaleString('en-US', { maximumFractionDigits: d, useGrouping: false }) : '' });
const D = (o, cal) => new Intl.DateTimeFormat(`en-GB-u-ca-${cal === 'j' ? 'persian' : 'gregory'}`, o);
export const dateText = (d, cal, o = { weekday: 'long', day: 'numeric', month: 'long' }) => D(o, cal).format(d);
export const monthText = (d, cal) => D({ month: 'long', year: 'numeric' }, cal).format(d).replace(' AP', '');
export const timeText = ms => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(ms);

const I = {
  today: '<circle cx="12" cy="12" r="8.8"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  plate: '<path d="M4 3v6.5a2.5 2.5 0 0 0 5 0V3M6.5 3v18M17 3c-2.2 1-3.2 3.6-3.2 6.5 0 2 1 3.5 3.2 3.500V21M17 3v10"/>',
  bell: '<path d="M7.5 6v12M4 9v6M16.5 6v12M20 9v6M7.5 12h9M2 12h2M20 12h2"/>', chart: '<path d="M4 20h16M7 20v-7M12 20V5M17 20v-10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M4.5 12.500l5 5L19.5 7"/>',
  cam: '<path d="M4 8h3l1.8-2.500h6.400L17 8h3a1.5 1.5 0 0 1 1.5 1.500v8A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.500v-8A1.5 1.5 0 0 1 4 8z"/><circle cx="12" cy="13.2" r="3.4"/>',
  next: '<path d="M9.5 5.500L16 12l-6.5 6.5"/>', prev: '<path d="M14.5 5.500L8 12l6.5 6.5"/>', trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  play: '<path d="M8 5.500v13l10.5-6.500z" fill="currentColor"/>', pause: '<path d="M8 5.500v13M16 5.500v13" stroke-width="4"/>', skip: '<path d="M7 5.500v13l9.5-6.500z" fill="currentColor"/><path d="M18.5 6v12"/>', back: '<path d="M17 5.500v13L7.5 12z" fill="currentColor"/><path d="M5.5 6v12"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.3" fill="currentColor"/><circle cx="15" cy="15" r="1.3" fill="currentColor"/><circle cx="15" cy="9" r="1.3" fill="currentColor"/><circle cx="9" cy="15" r="1.3" fill="currentColor"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.5"/>', scale: '<rect x="3.5" y="4" width="17" height="16" rx="4"/><path d="M8 9.500a5.5 5.5 0 0 1 8 0M12 11l1.8-3"/>', flame: '<path d="M12 3c.5 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.5 2.2-4.5.3 1.5 1 2.2 1.8 2.500C10.5 8.5 11 5 12 3z"/>',
  cube: '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.5"/>', pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', out: '<path d="M14 4H6v16h8M10 12h10M17 9l3 3-3 3"/>', heart: '<path d="M12 19.500S4 15 4 9.300A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.300c0 5.7-8 10.2-8 10.200z"/>', people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.4-3.6 2.7-5.5 6-5.500s5.6 1.9 6 5.500M15.5 5.700a3.2 3.2 0 0 1 0 5.700M17.5 14c2 .7 3.2 2.4 3.5 5"/>', sound: '<path d="M4 10v4h3.500L12 18V6L7.5 10zM15.5 9a4 4 0 0 1 0 6"/>', mute: '<path d="M4 10v4h3.500L12 18V6L7.5 10zM16 10l4 4M20 10l-4 4"/>',
};
const NS = 'http://www.w3.org/2000/svg';
export function icon(n) { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = I[n] || ''; return s; }
export function svg(tag, a = {}, ...kids) { const s = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) if (v !== null && v !== undefined) k.startsWith('on') ? s.addEventListener(k.slice(2), v) : s.setAttribute(k, v); return add(s, kids); }

/** A bumper plate seen from the front, in competition colours: used for people and for the add button. */
export const PLATES = ['#c5222a', '#2866c7', '#f0b400', '#2c8f50', '#e4e0d8', '#737a82'];
export function plate(color, center) {
  const c = (r, a) => svg('circle', { r, ...a }), ring = (r, stroke, w) => c(r, { fill: 'none', stroke, 'stroke-width': w });
  const s = svg('svg', { viewBox: '-50 -50 100 100', class: 'plate', 'aria-hidden': 'true' }, c(48, { fill: color }), ring(46, 'rgba(0,0,0,.28)', 4), ring(41, 'rgba(255,255,255,.20)', 1.5), c(31, { fill: 'rgba(0,0,0,.20)' }), c(22, { fill: '#dfe2e5' }), ring(22, 'rgba(0,0,0,.35)', 2));
  if (typeof center === 'string') s.append(svg('text', { y: 9.6, 'text-anchor': 'middle', 'font-size': 28, 'font-weight': 800, fill: '#16181a', 'font-family': 'Big Shoulders,Arial Narrow,sans-serif' }, center));
  else s.append(svg('path', { d: 'M0-10.500V10.500M-10.500 0H10.500'.replace(/(\.\d)00/g, '$1'), stroke: '#16181a', 'stroke-width': 5, 'stroke-linecap': 'square' }));
  return s;
}
export const btn = (label, onclick, cls = '', ic) => el(`button.btn${cls ? '.' + cls.split(' ').join('.') : ''}`, { type: 'button', onclick }, ic && icon(ic), label);
export const iconBtn = (ic, label, onclick) => el('button.iconbtn', { type: 'button', 'aria-label': label, title: label, onclick }, icon(ic));
export function stepper(value, { min = 0, max = 999, step = 1, d = 1, label = 'Amount', show = v => num(v, d), onchange }) {
  let v = value; const out = el('output', { text: show(v) }); const set = n => { v = Math.min(max, Math.max(min, Math.round(n * 100) / 100)); out.textContent = show(v); onchange(v); };
  const st = () => (typeof step === 'function' ? step(v) : step);
  return el('div.step', { role: 'group', 'aria-label': label }, el('button', { type: 'button', 'aria-label': 'Less', onclick: () => set(v - st()) }, icon('minus')), out, el('button', { type: 'button', 'aria-label': 'More', onclick: () => set(v + st()) }, icon('plus')));
}
export const toggle = (label, on, onchange, sub) => { const b = el('button.switch', { type: 'button', 'aria-pressed': String(!!on), onclick: () => { on = !on; b.setAttribute('aria-pressed', String(on)); onchange(on); } }, el('i'), el('span', {}, el('b', { text: label }), sub && el('small.mut', { style: { display: 'block', 'line-height': '1.5' }, text: sub }))); return b; };
export function choices(list, value, onchange, cls = 'opts') { const w = el(`div.${cls}`, { role: 'group' }); const draw = () => put(w, list.map(o => el(cls === 'opts' ? 'button.opt' : cls === 'chips' ? 'button.chip' : 'button', { type: 'button', 'aria-pressed': String(o.id === value), onclick: () => { value = o.id; draw(); onchange(value); } }, cls === 'opts' ? [el('b', { text: o.name }), o.sub && el('span', { text: o.sub })] : o.name))); draw(); return w; }

/** Bottom sheet on phones, centred panel on wide screens. */
export function sheet({ title, body, foot, onclose }) {
  const d = el('dialog', { 'aria-label': title }), close = () => { if (d.open) d.close(); };
  add(d, [el('div.shead', {}, el('h2', { text: title }), iconBtn('x', 'Close', close)), el('div.sbody', {}, body), foot && el('div.sfoot', {}, foot)]);
  d.addEventListener('click', e => { if (e.target === d) close(); }); d.addEventListener('close', () => { d.remove(); onclose?.(); }); document.body.append(d); d.showModal(); return { close, node: d };
}
let tm; export function toast(msg, action) { const t = $('#toast'); clearTimeout(tm); put(t, el('div', {}, el('span', { text: msg }), action && el('button', { type: 'button', text: action[0], onclick: () => { put(t); action[1](); } }))); tm = setTimeout(() => put(t), action ? 6500 : 3600); }

/* ---- the coach this person chose ---- */
let mine = AZI; export const setCoach = l => { mine = l ? fix(l) : AZI; }, coachLook = () => mine, coachName = () => mine.name, ownCoach = () => !isAzi(mine);
const studio = () => import('./coach/studio.js');
/** A picture of the coach doing a move: Azi's is a file, anyone else's is taken on this device. */
export function moveImg(id, o = {}) {
  const img = el('img', { alt: '', loading: 'lazy', ...o }); if (!ownCoach()) { img.src = `media/ex/${id}.jpg`; return img; }
  img.classList.add('wait'); const l = mine, go = () => studio().then(m => m.picture(l, 'move', id)).then(u => { img.src = u; }).catch(() => { img.src = `media/ex/${id}.jpg`; }).finally(() => img.classList.remove('wait'));
  const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '250px' }); io.observe(img); return img;
}
/** The coach at work beside "Start training". */
export function trainImg() {
  const img = el('img.who', { alt: '' }), azi = () => { img.src = 'media/ui/press.webp'; }; if (!ownCoach()) azi(); else studio().then(m => m.picture(mine, 'scene', 'train')).then(u => { img.src = u; }).catch(azi); return img;
}
/** The coach in live 3D over a still picture; the still stays if the device cannot draw 3D or draws it too slowly. */
export function coach(scene = 'cross', look = mine) {
  const own = !isAzi(look), file = n => `media/ui/${n === 'idle' ? 'cross' : n}.webp`, img = el('img', { alt: `Coach ${look.name}`, width: 420, height: 500 }), cv = el('canvas', { 'aria-hidden': 'true' }), box = el('div.pic', {}, img, cv);
  let stage, want = scene, seen = true, dead = false, S, H;
  const picture = () => { const n = want; if (!own) img.src = file(n); else studio().then(m => m.kept(look, 'scene', n === 'idle' ? 'cross' : n)).then(p => { if (p && want === n) img.src = p; }).catch(() => {}); };
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const fit = () => { const h = box.clientHeight || 340, w = Math.round(h * .84); cv.style.width = w + 'px'; cv.style.height = h + 'px'; stage?.size(w, h); };
  const run = () => { if (!stage) return; seen && !document.hidden && !still ? stage.play() : stage.pause(); };
  const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; run(); }), ro = new ResizeObserver(() => { fit(); if (still) stage?.frame(.1); });
  const stop = () => { io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', run); stage?.dispose(); stage = null; };
  const boot = async () => {
    try {
      const m = await studio(), { stage: st, SCENES } = await m.live(cv, look, { scene: true }); if (dead) return st.dispose(); S = SCENES; H = m.HERO; stage = st; stage.setMove(S[want]); stage.view = H(want); fit(); stage.frame(.1); if (own) m.keep(look, 'scene', want, cv); box.classList.add('live'); io.observe(box); ro.observe(box); document.addEventListener('visibilitychange', run); run();
      const n0 = stage.frames; if (!own) setTimeout(() => { if (!dead && stage?.running && seen && !document.hidden && stage.frames - n0 < 26) { stop(); box.classList.remove('live'); } }, 4500);
    } catch (e) { console.info('3D view unavailable, using the still picture', e); if (own && !img.src) img.src = file(want); }
  };
  picture(); if (!still || own) (globalThis.requestIdleCallback || setTimeout)(boot, { timeout: own ? 200 : 900 });
  return { node: box, scene(n, back) { want = n; if (!stage) picture(); else { stage.setMove(S[n]); stage.view = H(n); if (still) stage.frame(.1); } if (back) setTimeout(() => !dead && want === n && this.scene(back), 3600); }, stop() { dead = true; stop(); } };
}
