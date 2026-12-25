// The coach. The meshes are sculpted offline (tools/people), shaped here to the chosen look, and bent by 32 bones that follow a small pose object.
// Units: 1 is about 1.3 m. The coach faces +Z, the left side is +X, the floor is y = 0.
import * as THREE from '../../vendor/three.module.min.js';
import { makeHead } from './head.js';
import { C as C0 } from './hair.js';
import { SKIN, CLOTH } from './look.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const DIM = { ankle: .07, shin: .30, thigh: .31, hipX: .082, hipY: -.03, spine: .34, shX: .152, upper: .245, fore: .225, stand: .703 };
let memo = new Map(); const file = n => { if (!memo.has(n)) memo.set(n, fetch(new URL(`../../media/coach/${n}.json`, import.meta.url)).then(r => { if (!r.ok) throw new Error('coach data ' + n); return r.json(); }).catch(e => { memo.delete(n); throw e; })); return memo.get(n); };
/** The files a look needs: the shared parts, one body, and its clothes. */
export async function loadKit(look) { const x = look.sex, [core, body, top, bottom, scarf] = await Promise.all([file('core'), file(x), file(`${x}-${look.top}`), file(`${x}-${look.bottom}`), look.wear === 'scarf' ? file(x + '-scarf') : null]); return { core, body, top, bottom, scarf }; }

const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function open(d) { // unpacked once, then shared by every stage
  if (d._) return d._; const n = d.n, q = new Uint16Array(bytes(d.p).buffer), m = new Int8Array(bytes(d.m).buffer), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), o = { n, pos, nor, ao: bytes(d.a), idx: new Uint16Array(bytes(d.i).buffer) }; for (let i = 0; i < n * 3; i++) { const a = i % 3; pos[i] = d.lo[a] + q[i] / 65535 * (d.hi[a] - d.lo[a]); nor[i] = m[i] / 127; }
  if (d.d) { const e = new Int8Array(bytes(d.d).buffer); o.d = Float32Array.from(e, v => v / 127 * d.ds); } if (d.y) { o.y = Float32Array.from(new Int8Array(bytes(d.y).buffer), v => v / 127 * d.ys); o.yn = Float32Array.from(new Int8Array(bytes(d.yn).buffer), v => v / 127); o.ya = bytes(d.ya); } if (d.k) o.k = bytes(d.k); if (d.b) { o.b = bytes(d.b); o.w = bytes(d.w); }
  return Object.defineProperty(d, '_', { value: o })._;
}
const facets = (pos, idx) => { const n = new Float32Array(pos.length); for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; } } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n; };
/** build: -1 lean … 1 powerful; young: 0 … 1; hide: garments that cover this skin; paint(i, pos): colour of a point. */
function geometry(d, { flip = false, build = 0, young = 0, hide = 0, paint } = {}) {
  const o = open(d), n = o.n, pos = o.pos.slice(), nr = o.nor.slice(), cl = new Float32Array(n * 3); let idx = o.idx.slice();
  if (o.d && build) { const f0 = facets(pos, idx); for (let i = 0; i < pos.length; i++) pos[i] += o.d[i] * build; const f1 = facets(pos, idx); for (let i = 0; i < nr.length; i++) nr[i] += f1[i] - f0[i]; }
  if (o.y && young) for (let i = 0; i < o.y.length; i++) { pos[i] += o.y[i] * young; nr[i] += (o.yn[i] - o.nor[i]) * young; }
  for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(nr[i], nr[i + 1], nr[i + 2]) || 1; nr[i] /= l; nr[i + 1] /= l; nr[i + 2] /= l; const j = i / 3, a = ((o.ya && j < o.ya.length ? o.ao[j] * (1 - young) + o.ya[j] * young : o.ao[j]) / 255) ** 1.6; cl[i] = cl[i + 1] = cl[i + 2] = a; if (paint) { const c = paint(pos[i], pos[i + 1], pos[i + 2]); if (c) { cl[i] *= c[0]; cl[i + 1] *= c[1]; cl[i + 2] *= c[2]; } } if (flip) { pos[i] *= -1; nr[i] *= -1; } }
  if (flip) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  if (hide) idx = idx.filter((_, j) => { const t = j - j % 3; return !((o.k[idx[t]] & hide) && (o.k[idx[t + 1]] & hide) && (o.k[idx[t + 2]] & hide)); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (o.b) { g.setAttribute('skinIndex', new THREE.BufferAttribute(o.b, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(o.w, 4, true)); } return g;
}
/** Blush on cheeks and nose, darker skin round the eyes, and the shadow of shaved hair. */
function complexion(look, hc, hs, head) {
  const g = (x, y, z, c, r) => Math.exp(-((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) / r ** 2), man = look.sex === 'm', S = new THREE.Color(SKIN[look.skin]), T = head.hairColor.clone().multiplyScalar(.9), to = [T.r / S.r, T.g / S.g, T.b / S.b].map(v => Math.min(1.25, v)), cheek = man ? .28 : .55;
  return (px, py, pz) => {
    if (py < 1.10) return null; const x = Math.abs(px - hc[0]) / hs, y = (py - hc[1]) / hs, z = (pz - hc[2]) / hs, c = [1, 1, 1], mixTo = (k, t) => { for (let i = 0; i < 3; i++) c[i] += (t[i] - c[i]) * k; };
    mixTo(clamp(g(x, y, z, [.041, -.031, .064], .021)) * cheek, [1, .70, .62]); mixTo(g(x, y, z, [0, -.031, .094], .013) * .45, [1, .74, .66]); mixTo(g(x, y, z, [.083, -.004, -.01], .024) * .30, [1, .78, .70]); mixTo(clamp(g(x, y, z, [.030, 0, .078], .0215) - g(x, y, z, [.030, 0, .078], .010)) * .35, [.86, .74, .72]);
    for (let i = 0; i < 3; i++) c[i] **= 1.6;
    const beard = head.growth?.({ x, y, z }) || 0; if (beard > .01) mixTo(beard * .92, to);
    if (head.hair?.tint) { const dx = x - C0.x, dy = y - C0.y, dz = z - C0.z, e = Math.atan2(dy, Math.hypot(dx, dz)), a = Math.atan2(dx, dz), ear = x > .080 && y < .030 && z > -.040 ? 1 : 0, k = ear ? 0 : head.hair.tint(a, e); if (k > .01) mixTo(k, to); }
    return c;
  };
}

/** Bends a two-part limb: S and T are its ends, a and b its lengths, pole the side the joint points to. */
export function solve2(S, T, a, b, pole, E) {
  const d = V().subVectors(T, S); let L = d.length(); const max = (a + b) * .9985, min = Math.abs(a - b) * 1.05 + 1e-4;
  if (L > max) { T.copy(S).addScaledVector(d, max / L); L = max; } else if (L < min) L = min; d.normalize();
  const p = pole.clone().addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1).addScaledVector(d, -d.z); p.normalize();
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x)); return E.copy(S).addScaledVector(d, x).addScaledVector(p, h);
}
const m4 = () => new THREE.Matrix4(), one = V(1, 1, 1);
/** Orientation with Y along dir and X along the hinge. */
const frame = (dir, hinge, q = Q()) => { const Y = dir.clone().normalize(), X = hinge.clone().addScaledVector(Y, -hinge.dot(Y)).normalize(), Z = V().crossVectors(X, Y); return q.setFromRotationMatrix(m4().makeBasis(X, Y, Z)); };
const twistAbout = (from, to, axis) => { const a = from.clone().addScaledVector(axis, -from.dot(axis)).normalize(), b = to.clone().addScaledVector(axis, -to.dot(axis)).normalize(); return Math.atan2(V().crossVectors(a, b).dot(axis), a.dot(b)); };
const CLAV = 0, SHH = 1, UPR = 2, ELH = 3, FOR = 4, WRI = 5, HPH = 6, THI = 7, KNH = 8, SHI = 9, BIC = 10, QUA = 11, CAL = 12, at = (s, b) => 6 + 13 * s + b;

/* Hex dumbbell: rubber heads, chrome handle. Its handle lies along X. */
export function makeDumbbell(M, len = .112, r = .041, label = '8') {
  const g = new THREE.Group(), add = (geo, mat, x = 0) => { const m = new THREE.Mesh(geo, mat); m.position.x = x; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  add(new THREE.CylinderGeometry(.0112, .0112, len, 20).rotateZ(Math.PI / 2), M.steel); add(new THREE.SphereGeometry(1, 20, 14).scale(len * .30, .0132, .0132), M.steel);
  const w = r * 1.28, prof = [[0, 0], [.80, 0], [1, .16], [1, .84], [.80, 1], [0, 1]].map(([a, b]) => new THREE.Vector2(a * r, (b - .5) * w)), head = new THREE.LatheGeometry(prof, 6).toNonIndexed(); head.computeVertexNormals(); head.rotateZ(Math.PI / 2).rotateX(Math.PI / 6);
  for (const s of [-1, 1]) {
    add(head, M.rubber, s * (len / 2 + w / 2 - .004)); add(new THREE.CylinderGeometry(r * .52, r * .52, .0016, 28).rotateZ(Math.PI / 2), M.steel, s * (len / 2 + w - .0035)); add(new THREE.CylinderGeometry(r * .40, r * .40, .0022, 28).rotateZ(Math.PI / 2), M.red, s * (len / 2 + w - .0035));
  } return g;
}

const INKS = { // small line drawings, centred, about 200 wide
  flower(g) { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.ellipse(0, -44, 25, 35, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(0, -26); g.lineTo(0, -48); g.stroke(); g.restore(); } g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); for (const a of [.52, 3.66]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(84, 0); g.quadraticCurveTo(100, -18, 118, 0); g.quadraticCurveTo(100, 18, 84, 0); g.stroke(); g.restore(); } },
  barbell(g) { g.rotate(-.5); g.fillRect(-104, -5, 208, 10); for (const s of [1, -1]) { g.fillRect(s * 58 - 9, -46, 18, 92); g.fillRect(s * 80 - 7, -30, 14, 60); } },
  bolt(g) { g.beginPath(); [[22, -100], [-46, 14], [-4, 14], [-22, 100], [46, -20], [6, -20]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); },
  wave(g) { for (const y of [-34, 0, 34]) { g.beginPath(); g.moveTo(-100, y); for (let i = 0; i < 4; i++) g.bezierCurveTo(-100 + i * 50 + 16, y - 26, -100 + i * 50 + 34, y - 26, -100 + i * 50 + 50, y); g.lineWidth = 9; g.stroke(); } },
  star(g) { const s = r => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? r * .42 : r; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); }; s(94); g.stroke(); s(52); g.fill(); },
  heart(g) { g.beginPath(); g.moveTo(0, 80); g.bezierCurveTo(-130, -10, -70, -100, 0, -44); g.bezierCurveTo(70, -100, 130, -10, 0, 80); g.lineWidth = 11; g.stroke(); g.lineWidth = 7; g.beginPath(); g.moveTo(-62, 4); g.lineTo(-22, 4); g.lineTo(-8, -26); g.lineTo(10, 34); g.lineTo(22, 4); g.lineTo(62, 4); g.stroke(); },
};
export function createBody({ core, body, top, bottom, scarf }, look) {
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, metalness: 0, vertexColors: true, ...o }), plain = (color, o = {}) => std(color, { vertexColors: false, ...o }), cloth = k => CLOTH[k], edge = k => (k === 'black' || k === 'navy' ? '#d9d5cc' : '#17191c');
  const line = look.bottomC === 'white' || look.bottomC === 'yellow' ? '#1f2226' : '#f1ede6', wrapC = look.wear === 'band' || look.wear === 'none' ? (look.wear === 'none' ? '#17191c' : cloth(look.wearC)) : '#17191c', shoe = cloth(look.shoes), light = ['white', 'yellow', 'grey'].includes(look.shoes), accent = look.shoes === look.topC ? (light ? '#1f2226' : '#efece5') : cloth(look.topC);
  const mats = {
    skin: std(SKIN[look.skin], { roughness: .50 }), top: std(cloth(look.topC), { roughness: look.top === 'tee' ? .80 : .62, side: THREE.DoubleSide }), topTrim: std(edge(look.topC), { roughness: .55 }), legs: std(cloth(look.bottomC), { roughness: look.bottom === 'tights' ? .58 : .80 }), band: std(edge(look.bottomC), { roughness: .5 }), cuff: std(edge(look.bottomC), { roughness: .7 }), stripe: std(line, { roughness: .6 }), sock: std('#eceae5', { roughness: .85 }), wrap: std(wrapC, { roughness: .8 }), scarf: std(cloth(look.wearC), { roughness: .74 }), scarfTrim: std(new THREE.Color(cloth(look.wearC)).multiplyScalar(.72), { roughness: .7 }),
    upper: std(look.shoes === 'white' ? '#f3f1ec' : shoe, { roughness: .7 }), collar: std('#17191c', { roughness: .8 }), mid: std('#e9e6df', { roughness: .55 }), sole: std(accent, { roughness: .8 }), toe: std(look.shoes === 'white' ? '#cfccc5' : new THREE.Color(shoe).multiplyScalar(.7), { roughness: .6 }), shoeStripe: std(accent, { roughness: .5 }),
    steel: plain('#c5cbd2', { roughness: .22, metalness: .92 }), rubber: plain('#33383e', { roughness: .62 }), red: plain('#bf2026', { roughness: .5 }),
  };
  const man = look.sex === 'm', build = look.build, young = [1, .45, 0][look.age], bit = n => 1 << body.bits.indexOf(n), fit = { build, young }, data = { rest: { ...core.rest, ...body.rest }, head: core.head, hand: core.hand, shoe: core.shoe }, shX = body.rest.S[0];
  const skeletons = [], root = new THREE.Group(), bones = Array.from({ length: 32 }, () => new THREE.Bone()), rest = bones.map(m4), R = Object.fromEntries(Object.entries(data.rest).map(([k, v]) => [k, V(...v)])), flipX = v => V(-v.x, v.y, v.z);

  /* ---- joints -> bone matrices ---- */
  const bez = (J, u, out = V()) => { const k = 1 - u, L = DIM.spine * .42, a = V(0, L, 0).applyQuaternion(J.Qp).add(J.P0), b = V(0, -L, 0).applyQuaternion(J.Qc).add(J.C); return out.copy(J.P0).multiplyScalar(k * k * k).addScaledVector(a, 3 * k * k * u).addScaledVector(b, 3 * k * u * u).addScaledVector(J.C, u * u * u); };
  let first = null; // the resting limbs, seen from the chest and the pelvis
  function place(J, M) {
    const set = (i, p, q, s = one) => M[i].compose(p, q, s), breath = 1 + (J.breath || 0) * .016;
    set(0, J.P0, J.Qp); set(1, bez(J, .2265), Q().slerpQuaternions(J.Qp, J.Qc, .28)); set(2, bez(J, .4176), Q().slerpQuaternions(J.Qp, J.Qc, .72)); set(3, J.C, J.Qc, V(1 + (breath - 1) * .5, 1, breath)); set(4, J.N, J.Qn); set(5, J.HP, J.Qh);
    J.sides.forEach((o, i) => {
      const k = i ? -1 : 1, up = V().subVectors(o.E, o.S).normalize(), fo = V().subVectors(o.W, o.E).normalize(), qU = frame(up, o.hinge), qF = frame(fo, o.hinge), th = V().subVectors(o.K, o.H).normalize(), sh = V().subVectors(o.A, o.K).normalize(), qT = frame(th, o.knee), qS = frame(sh, o.knee);
      const inv = J.Qc.clone().invert(), invP = J.Qp.clone().invert(), local = { up: up.clone().applyQuaternion(inv), qU: inv.clone().multiply(qU), th: th.clone().applyQuaternion(invP), qT: invP.clone().multiply(qT) }; (first ||= [])[i] ||= local; const f = first[i];
      const half = (dir0, dir1, q0, q1, amount, tw) => { const sw = Q().setFromUnitVectors(dir0, dir1), X = V(1, 0, 0), t = twistAbout(X.clone().applyQuaternion(sw.clone().multiply(q0)), X.clone().applyQuaternion(q1), dir1); return Q().slerp(sw, amount).premultiply(Q().setFromAxisAngle(V().copy(dir0).lerp(dir1, amount).normalize(), t * tw)); };
      const flex = clamp(Math.acos(clamp(up.dot(fo), -1, 1)) / 2.1), bend = clamp(Math.acos(clamp(th.dot(sh), -1, 1)) / 2.2);
      set(at(i, CLAV), V().copy(J.C).add(o.lift), J.Qc); set(at(i, SHH), o.S, J.Qc.clone().multiply(half(f.up, local.up, f.qU, local.qU, .5, .35)));
      set(at(i, UPR), o.S, qU); set(at(i, FOR), o.E, qF); set(at(i, ELH), o.E, Q().slerpQuaternions(qU, qF, .5), V(1, 1 + .10 * flex, 1 + .16 * flex));
      // the wrist turns with the hand; resting = palm towards the body
      const front = V(0, 0, 1).applyQuaternion(qF), n0 = V().crossVectors(fo, front).multiplyScalar(k); let tw = o.palm ? twistAbout(n0, o.palm, fo) : 0; if (o.palm && Math.abs(tw) > 2.75) tw = 2.75 * Math.sign(tw); set(at(i, WRI), o.W, qF.clone().premultiply(Q().setFromAxisAngle(fo, tw * .92)));
      set(at(i, HPH), o.H, J.Qp.clone().multiply(half(f.th, local.th, f.qT, local.qT, .5, .4))); set(at(i, THI), o.H, qT); set(at(i, SHI), o.K, qS); set(at(i, KNH), o.K, Q().slerpQuaternions(qT, qS, .5), V(1, 1 + .10 * bend, 1 + .12 * bend));
      // working muscles swell
      const swell = (b, base, c, q, sx, sy, dy = 0) => { const p = V(...c).applyQuaternion(q).add(base).addScaledVector(V(0, 1, 0).applyQuaternion(q), dy); set(at(i, b), p, q, V(sx, sy, sx)); };
      swell(BIC, o.S, [0, .148, .012], qU, 1 + .24 * flex, 1 - .08 * flex, -.012 * flex); swell(QUA, o.H, [0, .150, .026], qT, 1 + .07 * (o.push || 0), 1); swell(CAL, o.K, [0, .082, -.018], qS, 1 + .16 * (o.toe || 0), 1 - .06 * (o.toe || 0), -.010 * (o.toe || 0));
    });
  }
  const restSide = m => { const f = v => (m ? flipX(v) : v.clone()), o = { S: f(R.S), E: f(R.E), W: f(R.W), H: f(R.H), K: f(R.K), A: f(R.A), lift: V() }; o.hinge = V().crossVectors(V().subVectors(o.E, o.S), V().subVectors(o.W, o.E)).normalize(); o.knee = V(1, 0, 0); return o; };
  const RN = V(0, .042, -.012), RH = V(0, .050, .002), restJ = { P0: R.P0.clone(), C: R.C.clone(), Qp: Q(), Qc: Q(), Qh: Q(), Qn: Q(), N: R.C.clone().add(RN), HP: R.C.clone().add(RN).add(RH), sides: [restSide(false), restSide(true)] };
  place(restJ, rest); const skeleton = new THREE.Skeleton(bones, rest.map(m => m.clone().invert()));
  const skinned = (geo, mat, sk = skeleton) => { if (!skeletons.includes(sk)) skeletons.push(sk); const m = new THREE.SkinnedMesh(geo, mat); m.bind(sk, m4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); return m; };

  /* the face first: its beard grows on the bent skin, and its hair decides where the scalp is dark */
  const bare = geometry(body.skin, fit), HC = V(...data.head.c), head = makeHead(data.head, body.face, look, bare); bare.dispose();
  const covers = bit(look.top) | bit(look.bottom) | (scarf ? bit('scarf') : 0); skinned(geometry(body.skin, { ...fit, hide: covers, paint: complexion(look, data.head.c, data.head.s, head) }), mats.skin);
  for (const [k, d] of Object.entries(top)) skinned(geometry(d, fit), k === 'main' ? mats.top : mats.topTrim); for (const [k, d] of Object.entries(bottom)) skinned(geometry(d, fit), k === 'main' ? mats.legs : mats[k]);
  skinned(geometry(body.sock, fit), mats.sock); if (look.wraps && look.top !== 'long') skinned(geometry(body.wrap, fit), mats.wrap); if (scarf) for (const [k, d] of Object.entries(scarf)) skinned(geometry(d, fit), k === 'main' ? mats.scarf : mats.scarfTrim);

  if (INKS[look.ink] && (look.top === 'crop' || look.top === 'tank')) { // ink on the left shoulder
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.translate(128, 128); g.strokeStyle = g.fillStyle = look.skin > 5 ? '#120d10' : '#2a2f3d'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; INKS[look.ink](g);
    const geo = geometry(body.ink, fit), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(body.ink.uv), 2)); mats.ink = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: .82, roughness: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); const m = skinned(geo, mats.ink); m.castShadow = false;
  }
  head.g.position.copy(HC).sub(restJ.HP); const headAt = new THREE.Group(); headAt.add(head.g); root.add(headAt); if (head.hair?.tails) root.add(head.hair.tails);

  /* ---- hands ---- */
  const HD = data.hand, big1 = man ? V(1.09, 1.07, 1.09) : one, foot = man ? V(1.07, 1, 1.06) : one, hands = [0, 1].map(i => {
    const k = i ? -1 : 1, b = Array.from({ length: 11 }, () => new THREE.Bone()), T = (x, y, z) => m4().makeTranslation(x, y, z), inv = [m4()], tb = V(HD.tb[0] * k, HD.tb[1], HD.tb[2]), td = V(HD.td[0] * k, HD.td[1], HD.td[2]);
    HD.fx.forEach((x, f) => { inv.push(T(-x * k, -HD.fy[f], 0), T(-x * k, -HD.fy[f] - HD.fl[f][0], 0)); }); inv.push(T(-tb.x, -tb.y, -tb.z), T(-tb.x - td.x * HD.tl[0], -tb.y - td.y * HD.tl[0], -tb.z - td.z * HD.tl[0]));
    const sk = new THREE.Skeleton(b, inv), mesh = skinned(geometry(HD, { flip: !!i }), mats.skin, sk), base = m4(), a = m4(), r = m4(), bell = makeDumbbell(mats); bell.visible = false; bell.matrixAutoUpdate = false; root.add(bell);
    return { mesh, bell, base, pose(p, q, grip, hold) {
      base.compose(p, q, big1); b[0].matrixWorld.copy(base); const g = grip;
      HD.fx.forEach((x, f) => { const spread = -(f - 1.5) * .055 * (1 - g) * k; r.makeRotationFromEuler(new THREE.Euler(.10 + 1.30 * g, 0, spread)); a.copy(base).multiply(T(x * k, HD.fy[f], 0)).multiply(r); b[1 + 2 * f].matrixWorld.copy(a); a.multiply(T(0, HD.fl[f][0], 0)).multiply(r.makeRotationX(.14 + 1.62 * g)); b[2 + 2 * f].matrixWorld.copy(a); });
      const q1 = Q().setFromAxisAngle(V(.55, .10 * k, -.82 * k).normalize(), .05 + .95 * g), q2 = Q().setFromAxisAngle(V(.35, .3 * k, -.88 * k).normalize(), .10 + .75 * g);
      a.copy(base).multiply(T(tb.x, tb.y, tb.z)).multiply(m4().makeRotationFromQuaternion(q1)); b[9].matrixWorld.copy(a); a.multiply(T(td.x * HD.tl[0], td.y * HD.tl[0], td.z * HD.tl[0])).multiply(m4().makeRotationFromQuaternion(q2)); b[10].matrixWorld.copy(a);
      bell.visible = !!hold; if (hold) { bell.matrix.compose(p, q, one).multiply(T(0, man ? .0640 : .0600, man ? .0285 : .0265)); bell.matrixWorldNeedsUpdate = true; }
    } };
  });
  /* ---- shoes: the front part stays flat when the heel lifts ---- */
  const BALL = V(0, -.060, .076), shoes = [0, 1].map(i => {
    const b = [new THREE.Bone(), new THREE.Bone()], sk = new THREE.Skeleton(b, [m4(), m4()]);
    for (const [k, d] of Object.entries(data.shoe)) { const g = geometry(d, { flip: !!i }), p = g.attributes.position, si = new Uint8Array(p.count * 4), sw = new Float32Array(p.count * 4); for (let n = 0; n < p.count; n++) { const t = smooth(.056, .092, p.getZ(n)); si[n * 4 + 1] = 1; sw[n * 4] = 1 - t; sw[n * 4 + 1] = t; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); skinned(g, mats[k === 'stripe' ? 'shoeStripe' : k], sk); }
    return (p, q, bend) => { const m = b[0].matrixWorld.compose(p, q, foot); b[1].matrixWorld.copy(m).multiply(m4().makeTranslation(BALL.x, BALL.y, BALL.z)).multiply(m4().makeRotationX(-bend)).multiply(m4().makeTranslation(-BALL.x, -BALL.y, -BALL.z)); };
  });
  const big = makeDumbbell(mats, .118, .050); big.visible = false; root.add(big);

  /* ---- pose ---- */
  const joints = {}, D = DIM;
  const balls = Array.from({ length: 10 }, () => [V(), 0]), Wh = m4(), hs = data.head.s;
  /** dt: seconds since the last pose, or null when the hair should come to rest at once. */
  function set(P, dt = null) {
    const Qp = P.pelvisQ, Qc = P.chestQ, Qh = P.headQ, P0 = P.pelvis, C = V(0, D.spine / 2, 0).applyQuaternion(Qp).add(P0).add(V(0, D.spine / 2, 0).applyQuaternion(Qc)), Yc = V(0, 1, 0).applyQuaternion(Qc), Xc = V(1, 0, 0).applyQuaternion(Qc), Zc = V(0, 0, 1).applyQuaternion(Qc);
    const J = { P0, C, Qp, Qc, Qh, Qn: Q().slerpQuaternions(Qc, Qh, .5), breath: P.breath }; J.N = RN.clone().applyQuaternion(Qc).add(C).addScaledVector(Zc, (P.headUp || 0) * .5); J.HP = RH.clone().applyQuaternion(J.Qn).add(J.N).addScaledVector(Zc, (P.headUp || 0) * .5);
    J.sides = [0, 1].map(i => {
      const s = i ? -1 : 1, A = i ? P.rh : P.lh, F = i ? P.rf : P.lf, S = V(s * shX, -.004, -.004).applyQuaternion(Qc).add(C), W = V(), E = V(), aim = V().subVectors(A.e || A.p, S).normalize(), up = clamp((aim.dot(Yc) + .05) / 1.05), fwd = clamp(aim.dot(Zc)) * (1 - up);
      const lift = V().addScaledVector(Yc, .046 * up + (P.shrug || 0)).addScaledVector(Xc, -s * (.012 * up + .010 * fwd)).addScaledVector(Zc, .016 * fwd - .010 * clamp(-aim.dot(Zc))); S.add(lift);
      if (A.ua) { E.copy(S).addScaledVector(A.ua, D.upper); W.copy(E).addScaledVector(A.fa, D.fore); } else { W.copy(A.p); solve2(S, W, D.upper, D.fore, A.pole, E); }
      const fa = V().subVectors(W, E).normalize(), back = V().crossVectors(A.pole || V().copy(Zc).negate(), V().subVectors(W, S)); if (back.lengthSq() < 1e-6) back.copy(Xc).negate();
      const hinge = V().crossVectors(V().subVectors(E, S), V().subVectors(W, E)).multiplyScalar(18).addScaledVector(back.normalize(), .035).normalize(); // a straight arm still knows which way it bends
      const H = V(s * D.hipX, D.hipY, 0).applyQuaternion(Qp).add(P0), T = F.p.clone(), K = V(); solve2(H, T, D.thigh, D.shin, F.pole, K); const kn = V().crossVectors(V().subVectors(K, H), V().subVectors(T, K)).multiplyScalar(14).addScaledVector(V().crossVectors(F.pole, V().subVectors(T, H)).normalize(), .05).normalize();
      const f = A.f ? A.f.clone() : fa.clone(), n = A.n ? A.n.clone() : Xc.clone().multiplyScalar(-s); return { S, E, W, hinge, palm: n, H, K, A: T, knee: kn, lift, push: P.push || 0, toe: F.toe || 0, f, n, hand: A, foot: F };
    });
    place(J, bones.map(b => b.matrixWorld));
    headAt.position.copy(J.HP); headAt.quaternion.copy(Qh);
    J.sides.forEach((o, i) => {
      const Y = o.f.normalize(), Z = o.n.addScaledVector(Y, -o.n.dot(Y)); if (Z.lengthSq() < 1e-6) Z.set(Y.y, -Y.x, .01); Z.normalize(); const q = Q().setFromRotationMatrix(m4().makeBasis(V().crossVectors(Y, Z), Y, Z)), fa = V().subVectors(o.W, o.E).normalize();
      hands[i].pose(V().copy(o.W).addScaledVector(fa, .006), q, o.hand.grip ?? 0, P.bells && o.hand.bell !== false); shoes[i](o.A, o.foot.q, o.foot.bend || 0);
    });
    // what long hair may rest on: skull, neck, chest and shoulders
    const at0 = V().copy(head.g.position).applyQuaternion(Qh).add(J.HP), wide = shX - .152; Wh.compose(at0, Qh, V(hs, hs, hs)); const ball = (i, x, y, z, r, q, from) => { balls[i][0].set(x, y, z).applyQuaternion(q).add(from); balls[i][1] = r; };
    ball(0, 0, .034, -.012, .0895 * hs, Qh, at0); ball(1, 0, -.045, .004, .066, Qh, at0); ball(2, 0, .035, -.006, .050, Qc, C); ball(3, 0, -.030, -.004, .078, Qc, C); for (const [i, s] of [[4, 1], [5, -1]]) { ball(i, s * .062, -.010, -.010, .062, Qc, C); ball(i + 2, s * (.112 + wide), .002, -.010, .046, Qc, C); ball(i + 4, s * .046, -.092, -.002, .076, Qc, C); }
    head.follow(Wh, Qh, dt, balls);
    big.visible = !!P.big; if (P.big) { big.position.copy(P.big.p); big.quaternion.copy(P.big.q); }
    head.setMouth(P.mouth || 'smile'); head.eyes(P.eyes ?? 1, P.squeeze); head.brows(P.brow || 0); Object.assign(joints, { C, P0, HP: J.HP, sides: J.sides });
  }
  return { root, set, joints, mats, head, look, settle() { head.hair?.settle(); }, dispose() { root.traverse(o => { o.geometry?.dispose?.(); }); skeletons.forEach(k => k.dispose()); mats.ink?.map.dispose(); Object.values(mats).forEach(m => m.dispose()); head.dispose(); } };
}
