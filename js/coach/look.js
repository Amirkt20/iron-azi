// Everything a coach can look like: the choices, the ready-made coaches, and a tidy-up for whatever was saved.
export const SKIN = ['#f3cab0', '#ebb695', '#e2a883', '#d0936a', '#b97a50', '#9c6240', '#7d4b30', '#613825', '#472a1d'];
export const HAIR = { black: '#1d1b1d', espresso: '#35241c', brown: '#5b3b27', auburn: '#7a3a20', ginger: '#b2572a', dark: '#8b6540', blond: '#dab078', platinum: '#ece0ca', grey: '#858b93', silver: '#e6e9ee', red: '#b01f2b', pink: '#d5568d', purple: '#7143b5', blue: '#2d6bcf', green: '#2f8a5c' };
export const EYES = { brown: '#6a3f1f', dark: '#33200f', hazel: '#7c6230', green: '#4d7a45', blue: '#3f78b0', grey: '#71818f' };
export const CLOTH = { red: '#bf2026', black: '#1f2226', white: '#e9e7e1', grey: '#7b828b', blue: '#1f56b0', navy: '#1c2a4a', green: '#1f7a4c', olive: '#5b6238', yellow: '#e2ae12', orange: '#d9601c', pink: '#d0527f', purple: '#6538a6' };
export const FRAME = { black: '#101214', tortoise: '#5e3518', gold: '#d8a941', silver: '#c9ced4', red: '#a81c22', blue: '#1f4fa0', white: '#ece9e2' };
const o = (...a) => a.map(([id, name]) => ({ id, name }));
export const SEX = o(['f', 'Woman'], ['m', 'Man']), AGE = o([0, 'Young'], [1, 'Middle-aged'], [2, 'Senior']), BUILD = o([-1, 'Lean'], [0, 'Athletic'], [1, 'Powerful']);
export const STYLES = o(['none', 'Shaved'], ['buzz', 'Buzz cut'], ['crop', 'Textured crop'], ['quiff', 'Quiff'], ['side', 'Side part'], ['slick', 'Slicked back'], ['curly', 'Curly top'], ['mohawk', 'Mohawk'], ['afro', 'Afro'], ['locs', 'Locs'], ['knot', 'Top knot'], ['mid', 'Shoulder length'], ['pixie', 'Pixie'], ['bob', 'Bob'], ['pony', 'Ponytail'], ['bun', 'Sleek bun'], ['updo', 'Curly updo'], ['braid', 'Long braid'], ['boxer', 'Boxer braids'], ['long', 'Long and straight'], ['wavy', 'Long and wavy']);
export const BEARDS = o(['none', 'Clean-shaven'], ['stubble', 'Stubble'], ['tache', 'Moustache'], ['handle', 'Handlebar'], ['goatee', 'Goatee'], ['short', 'Short beard'], ['full', 'Full beard'], ['long', 'Long beard']);
export const GLASSES = o(['none', 'None'], ['round', 'Round'], ['square', 'Square'], ['brow', 'Browline'], ['aviator', 'Aviator'], ['cat', 'Cat-eye'], ['sport', 'Sport']), LENS = o(['clear', 'Clear'], ['dark', 'Dark']);
export const WEAR = o(['none', 'Nothing'], ['band', 'Headband'], ['cap', 'Cap'], ['back', 'Cap, backwards'], ['beanie', 'Beanie'], ['scarf', 'Sport headscarf']);
export const TOPS = { f: o(['crop', 'Crop top'], ['tank', 'Tank top'], ['tee', 'T-shirt'], ['long', 'Long sleeve']), m: o(['tank', 'Tank top'], ['tee', 'T-shirt'], ['long', 'Long sleeve']) }, BOTTOMS = o(['tights', 'Tights'], ['shorts', 'Shorts'], ['joggers', 'Joggers']);
export const INK = o(['none', 'None'], ['flower', 'Flower'], ['barbell', 'Barbell'], ['bolt', 'Bolt'], ['wave', 'Wave'], ['star', 'Star'], ['heart', 'Heart']), EARS = o(['none', 'None'], ['hoops', 'Hoops'], ['studs', 'Studs']);

export const AZI = { name: 'Azi', sex: 'f', age: 2, build: 0, skin: 2, eyes: 'brown', hair: 'updo', hairC: 'silver', beard: 'none', glasses: 'round', frame: 'black', lens: 'clear', wear: 'band', wearC: 'black', top: 'crop', topC: 'red', bottom: 'tights', bottomC: 'red', shoes: 'white', ink: 'flower', ears: 'hoops', wraps: true };
const base = { ...AZI, age: 0, glasses: 'none', wear: 'none', ink: 'none', ears: 'none', wraps: false };
export const PRESETS = [AZI,
  { ...base, name: 'Kian', sex: 'm', skin: 2, hair: 'quiff', hairC: 'espresso', beard: 'short', glasses: 'square', eyes: 'hazel', top: 'tank', topC: 'black', bottom: 'shorts', bottomC: 'red', shoes: 'white', wraps: true },
  { ...base, name: 'Sara', sex: 'f', skin: 1, hair: 'pony', hairC: 'brown', eyes: 'green', top: 'crop', topC: 'navy', bottom: 'tights', bottomC: 'navy', ears: 'studs', shoes: 'pink' },
  { ...base, name: 'Reza', sex: 'm', age: 2, skin: 3, hair: 'side', hairC: 'grey', beard: 'tache', glasses: 'aviator', frame: 'silver', eyes: 'dark', top: 'tee', topC: 'olive', bottom: 'joggers', bottomC: 'black', shoes: 'black' },
  { ...base, name: 'Maya', sex: 'f', age: 0, build: 1, skin: 7, hair: 'afro', hairC: 'black', eyes: 'dark', wear: 'band', wearC: 'yellow', top: 'crop', topC: 'yellow', bottom: 'shorts', bottomC: 'black', ears: 'hoops', shoes: 'yellow' },
  { ...base, name: 'Leila', sex: 'f', age: 1, skin: 2, hair: 'bun', hairC: 'espresso', eyes: 'brown', wear: 'scarf', wearC: 'navy', top: 'long', topC: 'blue', bottom: 'joggers', bottomC: 'navy', shoes: 'white' },
  { ...base, name: 'Omar', sex: 'm', build: 1, skin: 6, hair: 'buzz', hairC: 'black', beard: 'full', eyes: 'dark', top: 'tank', topC: 'orange', bottom: 'joggers', bottomC: 'black', ink: 'bolt', shoes: 'orange' },
  { ...base, name: 'Nika', sex: 'f', skin: 0, hair: 'boxer', hairC: 'ginger', eyes: 'blue', top: 'tank', topC: 'white', bottom: 'shorts', bottomC: 'green', shoes: 'green', wraps: true },
];

const has = (list, v, d) => (list.some(x => x.id === v) ? v : d), col = (map, v, d) => (Object.hasOwn(map, v) ? v : d);
/** Whatever was saved, by any version, becomes a complete and valid look. */
export function fix(l) {
  if (!l || typeof l !== 'object') return AZI; const a = l.sex === 'm' ? PRESETS[1] : AZI, sex = l.sex === 'm' ? 'm' : 'f', n = v => (Number.isFinite(+v) ? +v : 0);
  return { name: String(l.name || a.name).trim().slice(0, 16) || a.name, sex, age: Math.min(2, Math.max(0, Math.round(n(l.age)))), build: Math.min(1, Math.max(-1, Math.round(n(l.build)))), skin: Math.min(SKIN.length - 1, Math.max(0, Math.round(n(l.skin)))), eyes: col(EYES, l.eyes, a.eyes),
    hair: has(STYLES, l.hair, a.hair), hairC: col(HAIR, l.hairC, a.hairC), beard: sex === 'm' ? has(BEARDS, l.beard, 'none') : 'none', glasses: has(GLASSES, l.glasses, 'none'), frame: col(FRAME, l.frame, 'black'), lens: has(LENS, l.lens, 'clear'), wear: has(WEAR, l.wear, 'none'), wearC: col(CLOTH, l.wearC, 'black'),
    top: has(TOPS[sex], l.top, 'tank'), topC: col(CLOTH, l.topC, 'red'), bottom: has(BOTTOMS, l.bottom, 'tights'), bottomC: col(CLOTH, l.bottomC, 'black'), shoes: col(CLOTH, l.shoes, 'white'), ink: has(INK, l.ink, 'none'), ears: has(EARS, l.ears, 'none'), wraps: !!l.wraps };
}
/** Same looks share pictures; the name makes no difference to them. */
export const look = l => { const { name, ...x } = fix(l); return x; };
export const sign = l => { let h = 7; for (const c of JSON.stringify(look(l))) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36); };
export const isAzi = l => !l || sign(l) === sign(AZI);
const pick = a => a[Math.floor(Math.random() * a.length)], maybe = (p, a, b) => (Math.random() < p ? a : b);
/** A random coach whose colours still go together. */
export function surprise(keep = {}) {
  const sex = pick(['f', 'm']), c = pick(['red', 'black', 'blue', 'navy', 'green', 'olive', 'orange', 'pink', 'purple', 'yellow']), calm = pick(['black', 'navy', 'grey', c]), age = pick([0, 0, 0, 1, 1, 2]), natural = ['black', 'espresso', 'brown', 'auburn', 'ginger', 'dark', 'blond'];
  const styles = sex === 'm' ? ['none', 'buzz', 'crop', 'quiff', 'side', 'slick', 'curly', 'mohawk', 'afro', 'locs', 'knot', 'mid'] : ['pixie', 'bob', 'pony', 'bun', 'updo', 'braid', 'boxer', 'long', 'wavy', 'afro', 'locs', 'curly'];
  return fix({ ...keep, sex, age, build: pick([-1, 0, 0, 1]), skin: Math.floor(Math.random() * SKIN.length), eyes: pick(Object.keys(EYES)), hair: pick(styles), hairC: age === 2 ? maybe(.8, pick(['grey', 'silver']), pick(natural)) : maybe(.85, pick(natural), pick(['pink', 'purple', 'blue', 'platinum', 'red'])), beard: sex === 'm' ? pick(['none', 'none', 'stubble', 'tache', 'handle', 'goatee', 'short', 'full', 'long']) : 'none', glasses: maybe(.5, 'none', pick(['round', 'square', 'brow', 'aviator', 'cat', 'sport'])), frame: pick(Object.keys(FRAME)), lens: maybe(.8, 'clear', 'dark'), wear: maybe(.6, 'none', pick(['band', 'cap', 'back', 'beanie'])), wearC: calm, top: pick(TOPS[sex]).id, topC: c, bottom: pick(BOTTOMS).id, bottomC: calm, shoes: pick(['white', 'black', c]), ink: maybe(.6, 'none', pick(INK).id), ears: maybe(sex === 'f' ? .3 : .8, 'none', pick(['hoops', 'studs'])), wraps: maybe(.4, true, false) });
}
