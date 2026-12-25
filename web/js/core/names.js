// Names and amounts as people read them. Diaries written before the app switched to English keep working: their units and names are translated when shown.
import { actById } from './engine.js';
const OLD = { 'کف دست': 'palm-size piece', 'نان کامل': 'whole bread', تکه: 'piece', ورق: 'slice', عدد: 'piece', برش: 'slice', پرس: 'serving', کفگیر: 'serving spoon', 'قاشق غذاخوری': 'tbsp', لیوان: 'glass', بسته: 'pack', پیاله: 'small bowl', کاسه: 'bowl', ملاقه: 'ladle', سیخ: 'skewer', فیله: 'fillet', قوطی: 'can', بشقاب: 'plate', لقمه: 'small wrap', 'ظرف متوسط': 'medium box', 'ظرف کوچک': 'small box', 'با دونر و سالاد': 'with doner and salad', '۱۵ سانتی': '15 cm', '۳۰ سانتی': '30 cm', منو: 'menu', '۶ عددی': '6 pieces', '۹ عددی': '9 pieces', '۲۰ عددی': '20 pieces', متوسط: 'medium', کوچک: 'small', بزرگ: 'large', 'با نان': 'with bread', مشت: 'handful', 'قاشق چای\u200cخوری': 'tsp', اسکوپ: 'scoop', حبه: 'cube', ساقه: 'stalk', نصف: 'half', خوشه: 'bunch', قاچ: 'wedge', حلقه: 'ring', ردیف: 'row', استکان: 'tea glass', فنجان: 'cup', ساشه: 'sachet', بطری: 'bottle', شات: 'shot', گرم: 'g', وعده: 'serving' };
export const unitName = u => OLD[u] || u || '';
/** A food the person added themselves, in today's shape. */
export const ownFood = f => ({ ...f, name: f.name || f.fa || '', al: f.al || [], s: (f.s || [['serving', 100]]).map(([u, g]) => [unitName(u), g]) });
export const mealName = (m, byId) => byId?.get(m.food)?.name || m.name;
export const actName = (a, moves) => (a.act === 'workout' ? 'Guided workout' : a.act?.startsWith('ex-') ? moves?.find(x => x.id === a.act.slice(3))?.name : actById(a.act)?.name) || a.name;

const FRAC = { .25: '¼', .5: '½', .75: '¾' };
export const amount = q => { const w = Math.floor(q + 1e-6), r = Math.round((q - w) * 100) / 100, x = FRAC[r]; return x ? (w ? w.toLocaleString('en-US') : '') + x : (+q).toLocaleString('en-US', { maximumFractionDigits: 1 }); };
const many = u => (u === 'half' ? 'halves' : /(s|x|ch|sh)$/.test(u) ? u + 'es' : u.endsWith('y') ? u.slice(0, -1) + 'ies' : u + 's');
/** "2 slices", "1½ cups", "200 g", "3 × 15 cm" */
export function qtyText(q, unit) {
  const u = unitName(unit); if (!u) return amount(q); if (/^(g|ml|tbsp|tsp)$/.test(u)) return `${amount(q)} ${u}`; if (/^\d/.test(u)) return q === 1 ? u : `${amount(q)} × ${u}`;
  if (/^(small|medium|large|menu|with .*)$/.test(u)) return q === 1 ? u : `${amount(q)} × ${u}`; return `${amount(q)} ${q > 1 ? many(u) : u}`;
}
