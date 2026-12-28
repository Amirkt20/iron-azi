// Calorie columns against the limit, and the weight line.
import { el, svg, num, put } from './ui.js';
const css = v => `var(--${v})`;
const nice = m => { const s = [500, 1000, 2000, 5000, 10000].find(x => m / x <= 5) || 20000; return [Math.ceil(m / s) * s, s]; };
const text = (x, y, t, a = {}) => svg('text', { x, y, 'font-size': 12.5, fill: css('mut'), ...a }, t);

/** rows: [{label, sub, eat, limit, burn, on, today, title}] */
export function columns(box, rows, { onpick } = {}) {
  const tip = el('div.tipbox', { hidden: true }), host = el('div.chart'), draw = () => {
    const W = Math.max(280, host.clientWidth || 340), H = W < 520 ? 250 : 310, L = 46, R = 4, T = 26, B = 40, iw = W - L - R, ih = H - T - B, n = rows.length;
    const top = Math.max(1000, ...rows.map(r => Math.max(r.eat, r.limit || 0))) * 1.08, [max, step] = nice(top), y = v => T + ih - v / max * ih, band = iw / n, bw = Math.min(24, band * .62), cx = i => L + band * (i + .5);
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Calories eaten each day against your limit' });
    for (let v = 0; v <= max; v += step) s.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: css('grid'), 'stroke-width': 1 }), text(L - 9, y(v) + 4, num(v), { 'text-anchor': 'end' }));
    rows.forEach((r, i) => {
      const x = cx(i) - bw / 2, a = Math.min(r.eat, r.limit), o = Math.max(0, r.eat - r.limit), g = svg('g', { tabindex: r.eat ? 0 : null, role: 'img', 'aria-label': `${r.title}: ${num(r.eat)} kcal, limit ${num(r.limit)}` });
      const show = () => { put(tip, el('b', { text: r.eat ? `${num(r.eat)} kcal` : 'Nothing logged' }), el('div', { text: r.title }), r.eat ? el('div', { text: `${num(Math.abs(r.eat - r.limit))} ${r.eat > r.limit ? 'over' : 'under'} the limit of ${num(r.limit)}` }) : null, r.burn ? el('div', { text: `${num(r.burn)} kcal burned training` }) : null); tip.hidden = false; const k = host.clientWidth / W, w = tip.offsetWidth; tip.style.left = Math.min(host.clientWidth - w, Math.max(0, cx(i) * k - w / 2)) + 'px'; tip.style.top = Math.max(0, (y(Math.max(r.eat, 1)) * k) - tip.offsetHeight - 8) + 'px'; };
      const hide = () => { tip.hidden = true; };
      g.append(svg('rect', { class: 'hit', x: L + band * i, y: T, width: band, height: ih, onpointerenter: show, onpointermove: show, onpointerleave: hide, onclick: () => { show(); onpick?.(r); } }));
      g.addEventListener('focus', show); g.addEventListener('blur', hide); g.addEventListener('keydown', e => { if (e.key === 'Enter') onpick?.(r); });
      const col = (v0, v1, fill, round) => { const y1 = y(v1), y0 = y(v0), h = Math.max(1, y0 - y1), c = round ? Math.min(4, h, bw / 2) : 0; return svg('path', { class: 'bar', 'pointer-events': 'none', fill, opacity: r.on === false ? .38 : 1, d: `M${x} ${y0}V${y1 + c}Q${x} ${y1} ${x + c} ${y1}H${x + bw - c}Q${x + bw} ${y1} ${x + bw} ${y1 + c}V${y0}Z` }); };
      if (r.eat) { g.append(col(0, a, css('cblue'), !o)); if (o) g.append(col(a + max * .008, r.eat + max * .004, css('cred'), true)); }
      s.append(g);
      if (r.label) { s.append(text(cx(i), H - 22, r.label, { 'text-anchor': 'middle', 'font-size': 13.5, 'font-weight': r.today ? 700 : 500, fill: css(r.today ? 'ink' : 'mut') })); if (r.sub) s.append(text(cx(i), H - 5, r.sub, { 'text-anchor': 'middle' })); }
    });
    // the limit can move when weight changes, so it is drawn as steps
    let d = ''; rows.forEach((r, i) => { const x0 = L + band * i, x1 = x0 + band; d += `${i ? 'L' : 'M'}${x0} ${y(r.limit)}L${x1} ${y(r.limit)}`; }); s.append(svg('path', { d, fill: 'none', stroke: css('chalk'), 'stroke-width': 1.5, 'stroke-dasharray': '6 4', 'pointer-events': 'none' }));
    // name the line where no tall column is in the way; otherwise above the plot
    const need = Math.ceil(92 / band), tall = r => r.eat > r.limit * .9, side = !rows.slice(-need).some(tall) ? 'end' : !rows.slice(0, need).some(tall) ? 'start' : 'top', last = rows[n - 1].limit;
    s.append(text(side === 'start' ? L + 2 : W - R, side === 'top' ? 14 : y(side === 'end' ? last : rows[0].limit) - 8, side === 'top' ? `Dashed line: limit ${num(last)} kcal` : `Limit ${num(last)}`, { 'text-anchor': side === 'start' ? 'start' : 'end', 'font-size': 13.5, 'font-weight': 600, fill: css('chalk') }));
    put(host, s, tip);
  };
  box.append(host); const ro = new ResizeObserver(draw); ro.observe(box); draw(); return () => ro.disconnect();
}

/** points: [{x: dayIndex, kg, title}], est: same shape for the calorie-based estimate.
    For the way to a goal: path (the planned line), goal ({x, kg}) and ends (the first and last day in words). */
export function weightLine(box, points, est, days, { path: way = [], goal, ends, label = 'Body weight' } = {}) {
  const tip = el('div.tipbox', { hidden: true }), host = el('div.chart'), draw = () => {
    const W = Math.max(280, host.clientWidth || 340), H = ends ? 250 : 230, L = 46, R = 14, T = 18, B = ends ? 34 : 16, all = [...points, ...est, ...way, ...(goal ? [goal] : [])].map(p => p.kg), lo = Math.floor(Math.min(...all) - .6), hi = Math.ceil(Math.max(...all) + .6), step = Math.max(1, Math.ceil((hi - lo) / 4)), x = i => L + (W - L - R) * i / Math.max(1, days - 1), y = v => T + (H - T - B) * (hi - v) / (hi - lo);
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
    for (let v = lo; v <= hi; v += step) s.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: css('grid') }), text(L - 9, y(v) + 4, num(v), { 'text-anchor': 'end' }));
    const path = a => a.map((p, i) => `${i ? 'L' : 'M'}${x(p.x).toFixed(1)} ${y(p.kg).toFixed(1)}`).join('');
    if (way.length) s.append(svg('path', { d: path(way), fill: 'none', stroke: css('chalk'), 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
    if (goal) s.append(svg('circle', { cx: x(goal.x), cy: y(goal.kg), r: 6, fill: css('panel'), stroke: css('chalk'), 'stroke-width': 2.5 }), text(Math.min(W - R, x(goal.x) + 6), y(goal.kg) + 24, `${num(goal.kg, 1)} kg`, { 'text-anchor': 'end', 'font-size': 15, 'font-weight': 700, fill: css('chalk') }));
    if (ends) s.append(text(L, H - 6, ends[0]), text(W - R, H - 6, ends[1], { 'text-anchor': 'end' }));
    if (est.length > 1) s.append(svg('path', { d: path(est), fill: 'none', stroke: css('cblue'), 'stroke-width': 2, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round' }));
    if (points.length > 1) s.append(svg('path', { d: path(points), fill: 'none', stroke: css('cgold'), 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    points.forEach(p => { const show = () => { put(tip, el('b', { text: `${num(p.kg, 1)} kg` }), el('div', { text: p.title })); tip.hidden = false; const k = host.clientWidth / W, w = tip.offsetWidth; tip.style.left = Math.min(host.clientWidth - w, Math.max(0, x(p.x) * k - w / 2)) + 'px'; tip.style.top = Math.max(0, y(p.kg) * k - tip.offsetHeight - 12) + 'px'; }; s.append(svg('circle', { cx: x(p.x), cy: y(p.kg), r: 5, fill: css('cgold'), stroke: css('panel'), 'stroke-width': 2 }), svg('circle', { cx: x(p.x), cy: y(p.kg), r: 14, fill: 'transparent', onpointerenter: show, onclick: show, onpointerleave: () => { tip.hidden = true; } })); });
    const last = points[points.length - 1]; if (last) { // beside a planned line the number goes where that line isn't
      const next = way.findIndex(p => p.x > last.x), i = Math.max(1, next < 0 ? way.length - 1 : next), p = way[i - 1], q = way[i], at = way.length ? p.kg + (q.kg - p.kg) * Math.min(1, Math.max(0, (last.x - p.x) / Math.max(1, q.x - p.x))) : 0, under = way.length && last.kg < at - .05 && y(last.kg) + 26 < H - B, side = way.length && !under && x(last.x) + 52 < W - R;
      s.append(text(side ? x(last.x) + 9 : Math.min(W - R - 16, Math.max(L + 18, x(last.x))), y(last.kg) + (under ? 23 : side ? -7 : -12), num(last.kg, 1), { 'text-anchor': side ? 'start' : 'middle', 'font-size': 15, 'font-weight': 700, fill: css('ink'), stroke: css('panel'), 'stroke-width': 4, 'paint-order': 'stroke' }));
    }
    put(host, s, tip);
  };
  box.append(host); const ro = new ResizeObserver(draw); ro.observe(box); draw(); return () => ro.disconnect();
}

/* front and back figure with the working muscles coloured */
const M = { // each muscle: shapes on the front (f) or back (b) figure; mirrored ones are given for one side only
  shoulders: ['f', 'e', 31, 47, 8, 7], chest: ['f', 'p', 'M49 44Q38 42 36 52Q37 62 49 60Z'], biceps: ['f', 'e', 25.5, 63, 4.6, 9.5], forearms: ['f', 'e', 21, 85, 4, 11], abs: ['f1', 'r', 42.5, 63, 15, 29, 6], obliques: ['f', 'p', 'M40.500 64Q36.500 70 37.500 82Q38.500 90 41 92Z'], hips: ['f', 'e', 41.5, 98, 5.5, 5], quads: ['f', 'e', 40.5, 122, 7.2, 18], adductors: ['f', 'e', 47.4, 114, 2.8, 11],
  traps: ['b1', 'p', 'M50 35L61 44L50 62L39 44Z'], upperback: ['b', 'p', 'M48.500 60L38 49Q34 60 39 75L48.500 80Z'], lowerback: ['b1', 'r', 43, 79, 14, 14, 5], triceps: ['b', 'e', 25.5, 63, 4.8, 10], glutes: ['b', 'e', 42, 102, 7.8, 8.5], hams: ['b', 'e', 40.8, 126, 7, 16], calves: ['b', 'e', 40.5, 160, 5.4, 13],
};
const BODY = 'M50 5a10.500 12 0 0 1 4.500 23L55 34Q70 37 73 47L79 78L82.500 104Q82 110 78.500 109L70 82L66.500 62L64 80Q66 96 65 110L62 145L60.500 176L63 184Q62 188 55 186L54 150L50.800 112H49.200L46 150L45 186Q38 188 37 184L39.500 176L38 145L35 110Q34 96 36 80L33.500 62L30 82L21.500 109Q18 110 17.500 104L21 78L27 47Q30 37 45 34L45.500 28A10.500 12 0 0 1 50 5Z'.replace(/(\.\d)00/g, '$1');
export function bodyMap(main, also) {
  const s = svg('svg', { viewBox: '10 0 180 206', role: 'img', 'aria-label': 'Working muscles, front and back' });
  [['f', 0, 'Front'], ['b', 100, 'Back']].forEach(([side, dx, name]) => {
    const g = svg('g', { transform: `translate(${dx})` }); g.append(svg('path', { d: BODY, fill: css('panel3'), stroke: css('line'), 'stroke-width': 1 }));
    const paint = (m, fill) => { const d = M[m]; if (!d || d[0][0] !== side) { if (m === 'shoulders' && side === 'b') { g.append(svg('ellipse', { cx: 31, cy: 47, rx: 7, ry: 6, fill }), svg('ellipse', { cx: 69, cy: 47, rx: 7, ry: 6, fill })); } return; } const mk = () => (d[1] === 'e' ? svg('ellipse', { cx: d[2], cy: d[3], rx: d[4], ry: d[5], fill }) : d[1] === 'r' ? svg('rect', { x: d[2], y: d[3], width: d[4], height: d[5], rx: d[6], fill }) : svg('path', { d: d[2].replace(/(\.\d)00/g, '$1'), fill })); g.append(mk()); if (d[0].length === 1) g.append(svg('g', { transform: 'translate(100) scale(-1 1)' }, mk())); };
    also.forEach(m => paint(m, css('cgold'))); main.forEach(m => paint(m, css('cred'))); g.append(svg('text', { x: 50, y: 203, 'text-anchor': 'middle' }, name)); s.append(g);
  });
  return s;
}
