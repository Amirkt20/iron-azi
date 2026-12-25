import { el, put, add, num, icon, btn, choices } from '../ui.js';
import * as E from '../core/engine.js';
import { pickFood, manual, reviewText, photoEntry } from './entry.js';

const CATS = [
  ['recent', 'Recent'], ['ir', 'Persian', 'stew soup kebab starter'], ['fast', 'Fast food', 'fast'], ['world', 'World', 'world'], ['egg', 'Eggs', 'egg'], ['meat', 'Meat & poultry', 'meat'], ['sea', 'Fish', 'sea'], ['rice', 'Rice, pasta, oats', 'rice'], ['bread', 'Bread', 'bread'], ['salad', 'Salad & veg', 'salad veg'], ['fruit', 'Fruit', 'fruit'], ['dairy', 'Dairy', 'dairy'], ['legume', 'Beans & tofu', 'legume'], ['nut', 'Nuts & dried fruit', 'nut dried'],
  ['subway', 'Subway', 'subway'], ['mcd', 'McDonald’s', 'mcd'], ['bk', 'Burger King', 'bk'], ['kfc', 'KFC', 'kfc'], ['dutch', 'Dutch', 'dutch'], ['snack', 'Snacks', 'snack'], ['sweet', 'Sweets', 'sweet'], ['drink', 'Drinks', 'drink'], ['fat', 'Oils & sauces', 'fat sauce'], ['mine', 'My foods', 'mine'],
].map(([id, name, c]) => ({ id, name, cats: (c || '').split(' ') }));
const SRC = { bls: 'German Nutrient Database (BLS 4.0)', usda: 'US Department of Agriculture', brand: 'The restaurant’s own numbers', recipe: 'Worked out from home recipes', label: 'Typical product labels', est: 'Common estimates' };

export function foodView(app) {
  const { S } = app, root = el('div'), list = el('ul.list'), more = el('div', { style: { display: 'grid', gap: '10px', 'padding-top': '14px' } }); let ext = null, limit = 40;
  const q = el('input', { id: 'foodq', type: 'search', value: S.draft.food || '', placeholder: `Search ${num(S.foods.length)} foods`, 'aria-label': 'Search foods', oninput: () => { S.draft.food = q.value; limit = 40; draw(); } });
  const file = el('input', { id: 'foodphoto', type: 'file', accept: 'image/*', hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) photoEntry(app, f); } });
  const recent = () => { const seen = new Map(); [...S.days.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 40).forEach(d => E.list(d.meals).reverse().forEach(m => { if (m.food && !seen.has(m.food)) { const f = S.ix.byId.get(m.food); if (f) seen.set(m.food, f); } })); return [...seen.values()].slice(0, 40); };
  let cat = S.draft.cat || 'recent'; if (cat === 'recent' && !recent().length) cat = 'ir';
  const chips = choices(CATS, cat, v => { cat = v; S.draft.cat = v; q.value = ''; S.draft.food = ''; limit = 40; draw(); }, 'chips');
  const row = f => { const [u, g] = f.s[0]; return el('li.item', {}, el('button.main', { type: 'button', style: { 'min-height': '46px' }, onclick: () => pickFood(app, f) }, el('b', { dir: 'auto', text: f.name }), el('small', { text: u === 'g' ? `${num(g)} g` : f.src === 'me' ? u : `${/^\d/.test(u) ? '' : '1 '}${u}, ${num(g, 1)} g` })), el('span.k', { text: `${num(f.k * g / 100)} kcal` }), icon('next')); };
  async function big() { if (!ext) { put(more, el('p', { text: 'Opening the big list…' })); try { ext = (await (await fetch('data/foods-ext.json')).json()).map(([id, name, k, p, c, f]) => ({ id, name, al: [], cat: 'ext', k, p, c, f, s: [['g', 100]], src: 'bls' })); } catch { return put(more, el('p.note.warn', { text: 'The big list didn’t open. Check your connection and try again.' })); } } const t = E.norm(q.value).split(' ').filter(Boolean), hit = ext.filter(f => t.every(w => f.name.toLowerCase().includes(w))).sort((a, b) => a.name.length - b.name.length).slice(0, 60); put(more, hit.length ? [el('h3', { text: `${num(hit.length)}${hit.length === 60 ? '+' : ''} from the big list` }), el('ul.list', {}, hit.map(row))] : el('p.mut', { text: 'Not in the big list either. Try a simpler word.' })); }
  function draw() {
    const s = q.value.trim(), all = s ? E.search(S.ix, s, 60) : cat === 'recent' ? recent() : S.foods.filter(f => CATS.find(c => c.id === cat).cats.includes(f.cat)); chips.hidden = !!s;
    put(list, all.slice(0, limit).map(row)); put(more);
    if (!all.length) add(more, el('div.empty', {}, el('b', { text: s ? `No match for “${s}”` : cat === 'recent' ? 'Nothing recent yet' : 'Empty for now' }), el('span', { text: s ? 'Describe it to the AI or enter the calories yourself.' : cat === 'recent' ? 'Foods you log show up here.' : 'Foods you add show up here.' })));
    if (all.length > limit) add(more, btn(`Show ${num(all.length - limit)} more`, () => { limit += 60; draw(); }, 'wide'));
    if (s) add(more, [S.store.ai && all.length < 4 ? btn('Estimate it with AI', () => reviewText(app, s), 'wide blue') : null, btn('Search 7,000 more ingredients and dishes', big, 'wide', 'search')]);
    add(more, btn('Add my own food', () => manual(app, s && !all.length ? s : ''), 'wide', 'pen'));
  }
  add(root, el('header.banner.food', {}, el('div.wrap', { style: { width: '100%' } }, el('h1', { text: 'Fuel' }), el('p', { text: 'Find what you ate, or photograph it.' }))));
  add(root, el('div.wrap', {}, el('section.stack', { style: { 'padding-bottom': '6px' } }, el('div', { style: { display: 'grid', 'grid-template-columns': 'minmax(0,1fr) auto', gap: '8px' } }, q, S.store.ai && S.store.ai.images !== false ? btn('Photo', () => file.click(), 'pri', 'cam') : null), chips, file), list, more, el('details', { style: { margin: '26px 0' } }, el('summary', { text: 'Where do these numbers come from?' }), el('p', { text: 'Every calorie count is an estimate and home cooking varies, so 10 to 20% off is normal. Sources:' }), el('ul', { style: { 'padding-left': '20px' } }, Object.entries(SRC).map(([k, v]) => el('li', { text: `${v}: ${num(S.foods.filter(f => f.src === k).length)} foods` }))), el('p.small.mut', { text: 'BLS 4.0 by the Max Rubner-Institut, licensed CC BY 4.0. Calories use the EU conversion factors.' }))));
  draw(); return { node: root, update() {} };
}
