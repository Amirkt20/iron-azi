// Turns short, readable pose descriptions into the world-space pose that body.js draws.
import * as THREE from '../../vendor/three.module.min.js';
import { DIM, solve2 } from './body.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const A = a => V(a[0], a[1], a[2]);
const RAD = Math.PI / 180;
const quat = ([x, y, z] = [0, 0, 0]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD, 'YXZ'));

/* timing helpers: t runs 0..1 over one repetition */
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k);
export const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
export const wave = t => .5 - .5 * Math.cos(t * TAU);                    // 0 -> 1 -> 0, smooth
export const rep = (t, up = .40, hold = .10, down = .40) => {            // 0 -> 1, hold, -> 0, rest
  t = ((t % 1) + 1) % 1; if (t < up) return ease(t / up); if (t < up + hold) return 1; if (t < up + hold + down) return 1 - ease((t - up - hold) / down); return 0;
};
export const rot = (v, axis, deg) => { const q = V(...v).applyAxisAngle(V(...axis).normalize(), deg * RAD); return [q.x, q.y, q.z]; };

/** Arm by directions: upper arm direction and forearm direction (chest frame unless space is 'world'). */
const mirror = v => v && [-v[0], v[1], v[2]];
export const both = o => ({ l: o, r: { ...o, ua: mirror(o.ua), fa: mirror(o.fa), at: mirror(o.at), pole: mirror(o.pole), f: mirror(o.f), n: Array.isArray(o.n) ? mirror(o.n) : o.n } });

const axesQ = ({ y, z }) => { const Y = A(y).normalize(), Z = A(z).addScaledVector(Y, -A(z).dot(Y)).normalize(), X = V().crossVectors(Y, Z); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); };

export function build(o) {
  const D = DIM, pelvisQ = o.axes ? axesQ(o.axes) : quat(o.rot), chestQ = pelvisQ.clone().multiply(quat(o.spine)), headQ = o.look ? quat(o.look) : chestQ.clone().multiply(quat(o.head));
  const Yp = V(0, 1, 0).applyQuaternion(pelvisQ), Yc = V(0, 1, 0).applyQuaternion(chestQ);
  const pelvis = o.chestAt ? A(o.chestAt).addScaledVector(Yp, -D.spine / 2).addScaledVector(Yc, -D.spine / 2) : A(o.at || [0, D.stand, 0]);
  const C = pelvis.clone().addScaledVector(Yp, D.spine / 2).addScaledVector(Yc, D.spine / 2);
  const arm = (h, s) => {
    const sp = h.space || 'chest', q = sp === 'world' ? new THREE.Quaternion() : sp === 'pelvis' ? pelvisQ : chestQ;
    const dir = v => A(v).applyQuaternion(q).normalize(), S = V(s * D.shX, -.004, -.004).applyQuaternion(chestQ).add(C), out = { grip: h.grip ?? 0, bell: h.bell };
    if (h.ua) { out.ua = dir(h.ua); out.fa = dir(h.fa); out.e = S.clone().addScaledVector(out.ua, D.upper); out.p = out.e.clone().addScaledVector(out.fa, D.fore); }
    else {
      out.p = sp === 'world' ? A(h.at) : A(h.at).applyQuaternion(q).add(sp === 'pelvis' ? pelvis : S); out.pole = dir(h.pole || [s * .4, -.2, -1]);
      const E = V(); solve2(S.clone(), out.p.clone(), D.upper, D.fore, out.pole, E); out.fa = V().subVectors(out.p, E).normalize(); out.e0 = E;
    }
    const fa = out.fa; out.f = h.f ? dir(h.f) : fa.clone();
    // palm: 'sup' faces the inner elbow side, 'pro' the opposite, 'neu' faces the midline, or a direction
    const X = V(1, 0, 0).applyQuaternion(chestQ);
    if (h.n === 'sup') out.n = V().crossVectors(fa, X); else if (h.n === 'pro') out.n = V().crossVectors(fa, X).negate(); else if (Array.isArray(h.n)) out.n = dir(h.n); else out.n = X.multiplyScalar(-s);
    if (!h.ua) delete out.fa;
    return out;
  };
  // A foot is given by its ankle (at, pitch), or, when the heel is up, by the ball of the foot on the floor (ball: [x, z], toe: heel angle, up: height).
  const leg = (f, s) => {
    const F = f || {}, yaw = (F.yaw ?? 9) * s, pitch = F.ball ? F.toe || 0 : F.pitch || 0, q = quat([pitch, yaw, (F.roll || 0) * s]), p = F.ball ? V(F.ball[0], .010 + (F.up || 0), F.ball[1]).sub(V(0, -.060, .076).applyQuaternion(q)) : F.at ? A(F.at) : V(s * .095, D.ankle, 0);
    if (F.space === 'pelvis') { p.applyQuaternion(pelvisQ).add(pelvis); q.premultiply(pelvisQ); } else if (F.like) q.premultiply(pelvisQ);
    const pole = F.pole ? A(F.pole) : V(s * .16, 0, 1).applyQuaternion(quat([0, (o.rot?.[1] || 0), 0])), bend = (F.bend ?? (F.ball ? F.toe || 0 : 0)) * RAD;
    return { p, q, pole, bend, toe: clamp(bend / 1.1) };
  };
  const L = o.arms?.l || o.arms || REST.l, R = o.arms?.r || REST.r;
  return {
    pelvis, pelvisQ, chestQ, headQ, lh: arm(L, 1), rh: arm(R, -1), lf: leg(o.lf || o.feet?.l, 1), rf: leg(o.rf || o.feet?.r, -1),
    bells: o.bells, big: o.big, mouth: o.mouth, eyes: o.eyes, squeeze: o.squeeze, brow: o.brow, breath: o.breath, push: o.push || 0, headUp: o.headUp || 0,
  };
}
export const REST = both({ ua: [.24, -1, -.02], fa: [.13, -1, .22], grip: .3 });

/** Blend two built poses (used by moves that travel between very different positions). */
export function mix(a, b, k) {
  if (k <= 0) return a; if (k >= 1) return b;
  const v = (x, y) => x.clone().lerp(y, k), q = (x, y) => x.clone().slerp(y, k), n = (x, y) => v(x, y).normalize();
  const arm = (x, y) => ({ p: v(x.p, y.p), pole: n(poleOf(x), poleOf(y)), f: n(x.f, y.f), n: n(x.n, y.n), grip: lerp(x.grip, y.grip, k), bell: x.bell });
  const poleOf = h => h.pole || V().subVectors(h.e, h.p).normalize();
  const leg = (x, y) => ({ p: v(x.p, y.p), q: q(x.q, y.q), pole: n(x.pole, y.pole), bend: lerp(x.bend, y.bend, k), toe: lerp(x.toe, y.toe, k) });
  return { ...(k < .5 ? a : b), headUp: lerp(a.headUp, b.headUp, k), pelvis: v(a.pelvis, b.pelvis), pelvisQ: q(a.pelvisQ, b.pelvisQ), chestQ: q(a.chestQ, b.chestQ), headQ: q(a.headQ, b.headQ), lh: arm(a.lh, b.lh), rh: arm(a.rh, b.rh), lf: leg(a.lf, b.lf), rf: leg(a.rf, b.rf) };
}
/** Key poses on a 0..1 timeline: [[time, builtPose, easing?], ...]; the first pose repeats at time 1. */
export function track(keys, t) {
  t = ((t % 1) + 1) % 1; const all = [...keys, [1, keys[0][1]]];
  for (let i = 1; i < all.length; i++) if (t <= all[i][0]) { const [t0, a] = all[i - 1], [t1, b, e] = all[i]; const k = (t - t0) / (t1 - t0); return mix(a, b, (e || ease)(k)); }
  return keys[0][1];
}
