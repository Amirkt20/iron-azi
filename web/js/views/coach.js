// "Your coach": hair, face, glasses, clothes and more, on a live 3D coach that turns under your finger.
import { el, put, icon, btn, iconBtn, choices, toast, sheet, setCoach } from '../ui.js';
import * as L from '../coach/look.js';

const HEAD = { az: 20, el: 3, d: 1.02, y: 1.235 }, FACE = { az: 16, el: 2, d: .92, y: 1.215 }, FULL = { az: 18, el: 4, d: 3.6, y: .69 }, CHEST = { az: 18, el: 3, d: 1.85, y: 1.04 }, LEGS = { az: 24, el: 4, d: 2.15, y: .45 }, ARM = { az: 56, el: 4, d: 1.22, y: 1.03, x: .13 };
const title = s => s[0].toUpperCase() + s.slice(1);
/** The pictures of every choice sit in one sheet, in this order (tools/thumbs.py). */
export const SHEET = [...L.STYLES.map(x => 'hair-' + x.id), ...L.BEARDS.map(x => 'beard-' + x.id), ...L.GLASSES.map(x => 'glasses-' + x.id), ...L.WEAR.map(x => 'wear-' + x.id), ...['f', 'm'].flatMap(s => L.TOPS[s].map(x => `top-${s}-${x.id}`)), ...L.BOTTOMS.map(x => 'bottom-' + x.id), ...L.INK.map(x => 'ink-' + x.id), ...L.EARS.map(x => 'ears-' + x.id)], COLS = 8;
const thumb = key => { const i = SHEET.indexOf(key), rows = Math.ceil(SHEET.length / COLS); return el('i.th', { 'aria-hidden': 'true', style: { 'background-size': `${COLS * 100}% ${rows * 100}%`, 'background-position': `${(i % COLS) / (COLS - 1) * 100}% ${Math.floor(i / COLS) / (rows - 1) * 100}%` } }); };
export const presetImg = p => `media/ui/p-${p.name.toLowerCase()}.webp`;
/** Ready-made coaches as cards. */
export function presets(value, onpick) {
  const w = el('div.casts', { role: 'group', 'aria-label': 'Ready-made coaches' }), draw = () => put(w, L.PRESETS.map(p => el('button', { type: 'button', 'aria-pressed': String(value && L.sign(value) === L.sign(p)), onclick: () => { value = p; draw(); onpick(p); } }, el('i', {}, el('img', { src: presetImg(p), alt: '', width: 420, height: 500, loading: 'lazy' })), el('b', { text: p.name })))); draw(); return { node: w, set(v) { value = v; draw(); } };
}

export function coachView(app) {
  const { S } = app, was = L.fix(S.me.coach), canvas = el('canvas', { role: 'img', 'aria-label': 'Your coach in 3D. Drag to turn.' }), wait = el('p.wait', { hidden: true, text: 'Getting dressed…' }), box = el('div.mirror', {}, canvas, wait), panel = el('div.opts2'), tabs = el('div.chips.tabs', { role: 'tablist', 'aria-label': 'What to change' }), nameTag = el('b');
  let look = S.draft.coach || was, tab = 'start', stage = null, T = null, gone = false, broken = false, slow; const changed = () => JSON.stringify(look) !== JSON.stringify(was);
  const TABS = [['start', 'Start'], ['body', 'Body', FULL], ['hair', 'Hair', HEAD], ['face', 'Face', FACE], ['glasses', 'Glasses', FACE], ['wear', 'Headwear', HEAD], ['top', 'Top', CHEST], ['bottom', 'Bottoms', LEGS], ['extra', 'Extras', ARM]];

  const viewOf = id => TABS.find(t => t[0] === id)[2] || FULL, act = n => { const o = { ...stage.view }, r = { ...stage.orbit }; stage.setMove(T.SCENES[n]); stage.view = o; stage.orbit = r; stage.t = .05; }; let calm;
  async function dress(scene) {
    if (!stage) return; clearTimeout(slow); slow = setTimeout(() => { wait.hidden = false; }, 260);
    try { if (await stage.setLook(look) && scene) { clearTimeout(calm); act(scene); stage.fly(viewOf(tab)); calm = setTimeout(() => { if (!gone && stage) act('idle'); }, 2600); } } catch { toast('Part of this outfit didn’t load. Check your connection and tap it again.'); } finally { clearTimeout(slow); wait.hidden = true; }
  }
  const set = (patch, scene) => { look = L.fix({ ...look, ...patch }); S.draft.coach = look; nameTag.textContent = look.name; dress(scene); draw(); };
  const swatches = (label, map, key, names) => el('div.field', {}, el('span', { text: label }), el('div.sw', { role: 'group', 'aria-label': label }, Object.entries(map).map(([id, c]) => el('button', { type: 'button', 'aria-label': names ? names(id) : title(id), title: names ? names(id) : title(id), 'aria-pressed': String(String(look[key]) === id), style: { '--c': c }, onclick: () => set({ [key]: names ? +id : id }) }))));
  const tiles = (label, list, key, pre, extra) => el('div.field', {}, label && el('span', { text: label }), el('div.tiles', { role: 'group', 'aria-label': label || title(key) }, list.map(o => el('button', { type: 'button', 'aria-pressed': String(look[key] === o.id), onclick: () => set({ [key]: o.id, ...(extra?.(o.id) || {}) }) }, thumb(`${pre}-${o.id}`), el('span', { text: o.name })))));
  const seg = (label, list, key, scene, extra) => el('div.field', {}, el('span', { text: label }), choices(list, look[key], v => set({ [key]: v, ...(extra?.(v) || {}) }, scene), 'seg'));
  const toSex = v => ({ hair: v === 'm' ? ({ updo: 'curly', pony: 'knot', bun: 'knot', pixie: 'crop', bob: 'mid', long: 'mid', wavy: 'mid', braid: 'knot', boxer: 'locs' }[look.hair] || look.hair) : ({ quiff: 'pixie', crop: 'pixie', side: 'pixie', slick: 'bun', knot: 'bun', none: 'pony', buzz: 'pony', mohawk: 'pixie' }[look.hair] || look.hair), top: v === 'm' && look.top === 'crop' ? 'tank' : look.top });

  const PANES = {
    start: () => [el('label.field', {}, el('span', { text: 'Your coach’s name' }), el('input', { id: 'coachname', type: 'text', maxlength: 16, dir: 'auto', value: look.name, autocomplete: 'off', oninput: e => { look = { ...look, name: e.target.value.trim().slice(0, 16) || 'Coach' }; S.draft.coach = look; nameTag.textContent = look.name; } })), el('div.field', {}, el('span', { text: 'Start from one of these, or let me surprise you' }), presets(look, p => set({ ...p }, 'hello')).node), btn('Surprise me', () => set(L.surprise({ name: look.name }), 'hello'), 'wide', 'dice')],
    body: () => [seg('Body', L.SEX, 'sex', null, toSex), seg('Age', L.AGE, 'age'), seg('Build', L.BUILD, 'build', 'flex'), swatches('Skin', Object.fromEntries(L.SKIN.map((c, i) => [i, c])), 'skin', i => `Skin tone ${+i + 1}`)],
    hair: () => [look.wear === 'scarf' ? el('p.note', { text: 'The headscarf covers the hair. Change it under Headwear to see the style.' }) : null, swatches('Hair colour', L.HAIR, 'hairC'), tiles('Style', L.STYLES, 'hair', 'hair')],
    face: () => [swatches('Eyes', L.EYES, 'eyes'), look.sex === 'm' ? tiles('Beard and moustache', L.BEARDS, 'beard', 'beard') : null, look.sex === 'm' && look.beard !== 'none' ? el('p.small.mut', { text: 'It takes the colour of the hair.' }) : null, tiles('Earrings', L.EARS, 'ears', 'ears')],
    glasses: () => [tiles('Frame', L.GLASSES, 'glasses', 'glasses'), look.glasses !== 'none' ? [seg('Lenses', L.LENS, 'lens'), swatches('Frame colour', L.FRAME, 'frame')] : null],
    wear: () => [tiles('On the head', L.WEAR, 'wear', 'wear'), look.wear !== 'none' ? swatches('Colour', L.CLOTH, 'wearC') : null],
    top: () => [tiles('Top', L.TOPS[look.sex], 'top', `top-${look.sex}`), swatches('Colour', L.CLOTH, 'topC')],
    bottom: () => [tiles('Bottoms', L.BOTTOMS, 'bottom', 'bottom'), swatches('Colour', L.CLOTH, 'bottomC'), swatches('Shoes', L.CLOTH, 'shoes')],
    extra: () => [tiles('Ink on the shoulder', L.INK, 'ink', 'ink'), look.ink !== 'none' && ['tee', 'long'].includes(look.top) ? el('p.small.mut', { text: 'It hides under this sleeve. A tank or crop top shows it.' }) : null, seg('Wristbands', [{ id: true, name: 'On' }, { id: false, name: 'Off' }], 'wraps')],
  };
  function draw() {
    const y = panel.scrollTop, x = [...panel.querySelectorAll('.tiles')].map(t => t.scrollLeft); put(tabs, TABS.map(([id, t]) => el('button.chip', { type: 'button', role: 'tab', 'aria-selected': String(id === tab), 'aria-pressed': String(id === tab), onclick: () => { tab = id; draw(); panel.scrollTop = 0; stage?.fly(viewOf(id)); tabs.children[TABS.findIndex(q => q[0] === id)].scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } }, t))); put(panel, PANES[tab]()); panel.scrollTop = y; panel.querySelectorAll('.tiles').forEach((t, i) => { t.scrollLeft = x[i] || 0; }); save.disabled = false;
  }
  const leave = () => { S.draft.coach = null; app.go(back); }, back = S.draft.coachFrom || 'today';
  const save = btn('Save coach', async () => { save.disabled = true; const l = L.fix(look), plain = L.isAzi(l) && l.name === 'Azi'; const { coach: _, ...rest } = S.me; if (await app.savePerson(plain ? rest : { ...rest, coach: l }, true)) { S.draft.coach = null; setCoach(plain ? null : l); toast(`${l.name} is your coach now.`); app.go(back); } else save.disabled = false; }, 'pri');
  const close = () => { if (!changed()) return leave(); const s = sheet({ title: 'Keep these changes?', body: [el('p', { text: `You haven’t saved ${look.name} yet.` })], foot: [btn('Discard', () => { s.close(); leave(); }), btn('Save coach', () => { s.close(); save.click(); }, 'pri')] }); };
  const root = el('div.dress', {}, el('header', {}, iconBtn('x', 'Close', close), el('h1', { text: 'Your coach' }), iconBtn('dice', 'Surprise me', () => set(L.surprise({ name: look.name }), 'hello'))), box, el('div.kit', {}, tabs, panel, el('footer', {}, nameTag, save))); nameTag.dir = 'auto'; nameTag.textContent = look.name;

  (async () => {
    wait.hidden = false; try {
      const m = await import('../coach/studio.js'), r = await m.live(canvas, look, { scene: true, turn: true }); if (gone) return r.stage.dispose(); stage = r.stage; T = r; stage.setMove(T.SCENES.idle); stage.view = { x: 0, z: 0, ...FULL }; const fit = () => stage?.size(box.clientWidth, box.clientHeight); fit(); new ResizeObserver(fit).observe(box); stage.play(); if (L.sign(stage.body.look) !== L.sign(look)) dress(); box.classList.add('on');
      canvas.addEventListener('pointerdown', () => box.classList.add('used'), { once: true });
    } catch (e) { console.warn(e); broken = true; put(box, el('p.wait', { text: 'This device can’t show the coach in 3D. You can still choose here, and other devices will show your coach.' })); } finally { if (!broken) wait.hidden = true; }
  })();
  draw(); return { node: root, bare: true, update() {}, stop() { gone = true; clearTimeout(calm); stage?.dispose(); stage = null; } };
}
