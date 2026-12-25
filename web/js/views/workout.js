// Full-screen session: the coach doing the move, a countdown, beeps, and an automatic log entry at the end. Red while working, blue while resting.
import { el, put, num, icon, btn, sheet, toast } from '../ui.js';
import * as E from '../core/engine.js';
import { player } from './move.js';
import { portrait } from './today.js';

export function startWorkout(app, set) {
  if (!set.length) return toast('No moves left with these choices. Change one of them.');
  const { S } = app, p = app.person(), X = id => S.ex.find(e => e.id === id); let i = 0, phase = 'ready', left = 5, paused = false, sound = true, last = performance.now(), done = 0, burn = 0, raf, lock, ac, beeped = -1;
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch { /* no sound here */ }
  const beep = (hz, t = .12) => { if (!ac || !sound) return; const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(.18, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + t); };
  navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {});
  const fill = el('i'), count = el('b'), film = player(), mid = el('div.mid', {}, film.node), clock = el('div.clock', { role: 'timer' }), word = el('span.word'), title = el('h2'), sub = el('p');
  const round = (ic, label, fn, big) => el(`button.round${big ? '.big' : ''}`, { type: 'button', 'aria-label': label, title: label, onclick: fn }, icon(ic)), pauseB = round('pause', 'Pause', () => { paused = !paused; put(pauseB, icon(paused ? 'play' : 'pause')); pauseB.setAttribute('aria-label', paused ? 'Resume' : 'Pause'); paused ? film.pause() : film.play(); }, true), sndB = el('button.iconbtn', { type: 'button', 'aria-label': 'Sound', onclick: () => { sound = !sound; put(sndB, icon(sound ? 'sound' : 'mute')); } }, icon('sound'));
  const root = el('div.play', { role: 'dialog', 'aria-label': 'Training session' }, el('div.head', {}, el('button.iconbtn', { type: 'button', 'aria-label': 'End session', onclick: () => finish(false) }, icon('x')), el('div.bars', { 'aria-hidden': 'true' }, fill), count, sndB), mid, el('div.foot', {}, clock, el('div', {}, word, title), sub, el('div.ctl', {}, round('back', 'Previous move', () => jump(-1)), pauseB, round('skip', 'Next move', () => jump(1)))));
  const show = () => {
    root.dataset.phase = phase; fill.style.width = `${(i + (phase === 'rest' ? .8 : .1)) / set.length * 100}%`; count.textContent = `${num(i + 1)} of ${num(set.length)}`; const x = X(set[i].id), nx = set[i + 1] && X(set[i + 1].id), at = phase === 'rest' ? nx : x;
    film.show(at.id, at.name); word.textContent = phase === 'rest' ? 'Rest. Up next:' : phase === 'ready' ? 'Get ready:' : 'Work'; title.textContent = at.name; sub.textContent = phase === 'work' ? x.how[1] || x.how[0] : at.how[0];
  };
  const jump = d => { i = Math.min(set.length - 1, Math.max(0, i + d)); phase = 'ready'; left = 3; beeped = -1; show(); };
  const tick = now => {
    raf = requestAnimationFrame(tick); const dt = Math.min(1.2, (now - last) / 1000); last = now; if (paused || document.hidden) return; left -= dt;
    if (phase !== 'ready') { done += dt; burn += E.netPerMin(X(set[i].id).met, p) * dt / 60; }
    const s = Math.max(0, Math.ceil(left)); clock.textContent = num(s); if (s <= 3 && s > 0 && s !== beeped) { beeped = s; beep(660); }
    if (left > 0) return; beeped = -1; beep(990, .3);
    if (phase === 'ready') { phase = 'work'; left = set[i].work; show(); } else if (phase === 'work') { if (i === set.length - 1) return finish(true); phase = 'rest'; left = set[i].rest; show(); } else { i++; phase = 'work'; left = set[i].work; show(); }
  };
  const close = () => { cancelAnimationFrame(raf); removeEventListener('keydown', key); lock?.release?.().catch(() => {}); ac?.close?.().catch(() => {}); film.stop(); root.remove(); document.body.style.overflow = ''; };
  const key = e => { if (e.key === 'Escape') finish(false); if (e.key === ' ') { e.preventDefault(); pauseB.click(); } };
  async function finish(all) {
    const min = Math.round(done / 60); close(); if (min < 1) return; const at = Date.now(), k = Math.round(burn), e = { id: at.toString(36) + 'w', at, name: 'Guided workout', act: 'workout', min, kcal: k }; await app.patch(E.iso(), { acts: { [e.id]: e } });
    const pic = portrait('cheer'), s = sheet({ title: all ? 'Session complete' : 'Good work', onclose: () => pic.stop(), body: [pic.node, el('div.facts', {}, el('div', {}, el('span', { text: 'Time' }), el('b', { text: `${num(min)} min` })), el('div', {}, el('span', { text: 'Burned, estimated' }), el('b', { text: `${num(k)} kcal` }))), el('p.small.mut', { text: 'It’s in today’s log. Walk slowly for two minutes, then stretch.' })], foot: [btn('Done', () => { s.close(); app.go('today'); }, 'pri')] });
  }
  document.body.append(root); document.body.style.overflow = 'hidden'; addEventListener('keydown', key); show(); raf = requestAnimationFrame(tick);
}
