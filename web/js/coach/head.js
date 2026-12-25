// The face: eyes, brows, mouths, facial hair, glasses and what sits on the head. Head coordinates: y = 0 at the eyes, z forward, her left is +x.
import * as THREE from '../../vendor/three.module.min.js';
import { SKIN, HAIR, EYES, CLOTH, FRAME } from './look.js';
import { V, TAU, clamp, smooth, mix, C, dirA, on, makeHair, fibres, headSkin, coat, polar, hairline, Locks } from './hair.js';
const PI = Math.PI, sin = Math.sin, cos = Math.cos;
const mesh = (geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; return m; };
const curve = (pts, closed) => new THREE.CatmullRomCurve3(pts, closed), tube = (pts, r, mat, seg = 24, closed = false, side = 8) => mesh(new THREE.TubeGeometry(curve(pts, closed), seg, r, side, closed), mat);
/** A tube whose thickness changes along its length; out flattens it against a surface. */
function strand(pts, rad, seg, side = 6, flat = 1, out = null) {
  const c = curve(pts), f = c.computeFrenetFrames(seg), P = [], N = [], I = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, p = c.getPointAt(t), r = rad(t); let A = f.normals[i], B = f.binormals[i]; if (out) { const T = f.tangents[i]; A = out(p).addScaledVector(T, -out(p).dot(T)).normalize(); B = V().crossVectors(T, A); } for (let j = 0; j < side; j++) { const a = j / side * TAU, u = cos(a), w = sin(a), n = V().addScaledVector(A, u / flat).addScaledVector(B, w).normalize(); N.push(n.x, n.y, n.z); P.push(p.x + (A.x * u * flat + B.x * w) * r, p.y + (A.y * u * flat + B.y * w) * r, p.z + (A.z * u * flat + B.z * w) * r); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < side; j++) { const a = i * side + j, b = i * side + (j + 1) % side; I.push(a, b, a + side, b, b + side, a + side); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
/** A sheet from a grid of points. */
function sheet(nu, nv, f, closed = false) { const P = [], I = [], T = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = f(i / nu, j / nv); P.push(p.x, p.y, p.z); T.push(i / nu, j / nv); } const m = nv + 1; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * m + j; I.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); if (closed) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j, b = nu * m + j, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } } return g; }
function eyeTexture(color) {
  const S = 512, cv = document.createElement('canvas'), c = new THREE.Color(color), rgb = (k, a = 1) => { const q = c.clone().multiplyScalar(k).convertLinearToSRGB(); return `rgba(${[q.r, q.g, q.b].map(v => Math.round(clamp(v) * 255)).join()},${a})`; }; cv.width = S * 2; cv.height = S; const g = cv.getContext('2d'); g.fillStyle = '#f6f1ec'; g.fillRect(0, 0, S * 2, S);
  const x = S / 2, y = S / 2, r = 88; g.save(); g.translate(x, y); let k = g.createRadialGradient(0, 0, r * .3, 0, 0, r); k.addColorStop(0, rgb(1.7)); k.addColorStop(.55, rgb(1)); k.addColorStop(.88, rgb(.34)); k.addColorStop(1, rgb(.13)); g.fillStyle = k; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.strokeStyle = rgb(3.2, .45); g.lineWidth = 2.4; for (let i = 0; i < 44; i++) { const a = i / 44 * TAU + .3 * sin(i * 7); g.beginPath(); g.moveTo(cos(a) * r * .46, sin(a) * r * .46); g.lineTo(cos(a) * r * (.70 + .12 * sin(i * 5)), sin(a) * r * (.70 + .12 * sin(i * 5))); g.stroke(); }
  g.fillStyle = '#0d0805'; g.beginPath(); g.arc(0, 0, r * .46, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-r * .34, -r * .38, r * .20, 0, TAU); g.fill(); g.globalAlpha = .7; g.beginPath(); g.arc(r * .34, r * .36, r * .09, 0, TAU); g.fill(); g.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/* ---- where a beard grows, in head coordinates ---- */
const lipTop = x => -.0600 + .0098 * Math.min(1.35, (x / .0305) ** 2), lipLow = x => -.0745 + .0190 * Math.min(1.3, (x / .0330) ** 2);
const ramp = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i]; return p + (q - p) * (x - a) / (b - a); } return T.at(-1)[1]; };
const CHEEK = [[0, -.041], [.028, -.0480], [.040, -.0500], [.054, -.0450], [.065, -.0330], [.0715, -.0130], [.0755, .012], [.079, .036]];
const JAW = [[-.128, .026], [-.115, .042], [-.095, .060], [-.070, .074], [-.050, .090], [.040, .090]];
/** 0..1 for the moustache and for the rest of the beard; soft at the edges. */
function growth(x, y, z) {
  const u = Math.abs(x); if (z < -.034 || y < -.128 || y > .040) return [0, 0];
  const inside = smooth(.004, -.004, u - ramp(JAW, y)); if (inside <= 0) return [0, 0]; // neck and shoulders stay bare
  const tache = smooth(-.0022, .0022, y - lipTop(x) - .0005) * smooth(-.0435, -.0470, y - .16 * Math.max(0, u - .012)) * smooth(.041, .033, u) * (z > .03 ? 1 : 0);
  const mouth = z > .03 && u < .036 ? smooth(-.0015, .0025, lipLow(x) - y) + smooth(.0310, .0355, u) * 1 : 1, side = smooth(-.0045, .0045, ramp(CHEEK, u) - y), back = smooth(-.007, .005, z - mix(.0095, -.0150, smooth(-.030, -.052, y))), neck = smooth(-.126, -.108, y - .28 * Math.min(0, z - .02));
  return [tache, clamp(mouth) * side * back * neck * inside];
}
const BEARD = { // moustache height, beard height, chin extra; keep(x) limits it to the chin
  stubble: { tint: .46 }, tache: { t: .0048, tint: .0 }, handle: { t: .0040 }, goatee: { t: .0034, b: .0046, chin: .0040, keep: u => smooth(.034, .024, u) }, short: { t: .0030, b: .0034, chin: .0022, tint: .55 }, full: { t: .0050, b: .0085, chin: .0090, tint: .7, locks: 1 }, long: { t: .0054, b: .0098, chin: .0120, tint: .7, locks: 2.6 },
};

/** geo: the bent skin in body coordinates; it carries the beard. */
export function makeHead(D, face, look, geo) {
  const man = look.sex === 'm', M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o }), g = new THREE.Group(); g.scale.setScalar(D.s);
  const skin = new THREE.Color(SKIN[look.skin]), hairC = new THREE.Color(HAIR[look.hairC]), hl = { h: 0, s: 0, l: 0 }; hairC.getHSL(hl); const pale = hl.l > .55, tint = (c, k) => skin.clone().lerp(new THREE.Color(c), k), rosy = tint('#b5423f', man ? .34 : .58), browC = hairC.clone().multiplyScalar(pale ? .30 : .72).lerp(new THREE.Color(pale ? '#6b6765' : '#2a211d'), .35);
  const k = [0, .55, 1][look.age], F = face, zs = F.old.map((v, i) => v * k + F.young[i] * (1 - k)), z = (x, y) => { const u = clamp(Math.abs(x) / F.x[1]) * (F.x[2] - 1), v = clamp((y - F.y[0]) / (F.y[1] - F.y[0])) * (F.y[2] - 1), i = Math.min(F.x[2] - 2, u | 0), j = Math.min(F.y[2] - 2, v | 0), a = u - i, b = v - j, w = F.x[2], q = (p, r) => zs[r * w + p]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }, onF = (x, y, lift = 0) => V(x, y, z(x, y) + lift);
  const onL = (x, y, lift) => V(x, y, Math.min(z(x, y), z(x, -.0530) + .0030) + lift), wearC = CLOTH[look.wearC], metal = look.frame === 'gold' || look.frame === 'silver', dark = look.lens === 'dark';
  const mats = { eye: M('#ffffff', { map: eyeTexture(EYES[look.eyes]), roughness: .08 }), lid: M(skin.clone().multiply(new THREE.Color('#f7e8e2')).lerp(rosy, .06), { roughness: .55, emissive: skin.clone().multiplyScalar(.10) }), lash: M('#1d1412', { roughness: .8 }), brow: M(browC, { roughness: .9 }), lip: M(rosy, { roughness: man ? .55 : .42 }), dark: M('#3a1114', { roughness: .8, side: THREE.DoubleSide }), tongue: M('#c9565c', { roughness: .5, side: THREE.DoubleSide }), teeth: M('#fbf8f2', { roughness: .25, side: THREE.DoubleSide }), frame: M(FRAME[look.frame], metal ? { roughness: .22, metalness: .85 } : { roughness: .18 }), line: M(skin.clone().multiplyScalar(.62).lerp(new THREE.Color('#7a3a2a'), .15), { roughness: .8 }),
    lens: new THREE.MeshPhysicalMaterial({ color: dark ? '#14181d' : '#ffffff', transparent: true, opacity: dark ? .86 : .10, roughness: .04, depthWrite: false, side: THREE.DoubleSide }), glint: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: dark ? .30 : .55 }), band: M(wearC, { roughness: .75 }), wear: M(wearC, { roughness: .82, side: THREE.DoubleSide }), seam: M(new THREE.Color(wearC).multiplyScalar(.62), { roughness: .8 }), logo: M(look.wearC === 'white' || look.wearC === 'yellow' ? '#17191c' : '#efece5', { roughness: .6 }), gold: M('#e3b04b', { roughness: .22, metalness: .85 }) };
  const sph = new THREE.SphereGeometry(1, 40, 28), covered = look.wear === 'scarf';

  /* eyes: turning balls under real lids */
  const EX = .0302, EY = .0008, EZ = .0655, ER = .0170, eyes = [], brows = [];
  for (const s of [1, -1]) {
    const e = new THREE.Group(); e.position.set(s * EX, EY, EZ); e.rotation.y = s * .10; const ball = mesh(sph, mats.eye, 0, 0, 0, ER); e.add(ball);
    const cap = a => new THREE.SphereGeometry(ER * 1.055, 36, 18, 0, TAU, 0, a), up = new THREE.Group(), lo = new THREE.Group(), A = 1.30; up.add(mesh(cap(A), mats.lid)); const rim = []; for (let i = 0; i <= 18; i++) { const a = (i / 18 - .5) * 2.35; rim.push(V(sin(a) * sin(A), cos(A), cos(a) * sin(A)).multiplyScalar(ER * 1.066)); }
    up.add(mesh(strand(rim, t => (man ? .0009 : .0013) * sin(PI * clamp(t * .94 + .03)) ** .5, 26), mats.lash));
    if (!man) { const dir = V(s * .9, .5, .25).normalize(); for (const q of [0, .35, .7]) { const p = (s > 0 ? rim[18 - Math.round(q * 7)] : rim[Math.round(q * 7)]).clone(); up.add(tube([p, p.clone().addScaledVector(dir, .0030), p.clone().addScaledVector(dir, .0052).add(V(0, .0012, 0))], .0006, mats.lash, 6, false, 5)); } }
    lo.add(mesh(cap(A), mats.lid)); e.add(up, lo); g.add(e); eyes.push({ up, lo, ball });
    const pts = (man ? [[.0105, .0272], [.0200, .0312], [.0330, .0342], [.0455, .0318], [.0545, .0250]] : [[.0110, .0290], [.0210, .0345], [.0330, .0362], [.0440, .0325], [.0520, .0262]]).map(([x, y]) => onF(s * x, y, man ? .0024 : .0034)), b = mesh(man ? strand(pts, t => .0056 * (1 - .62 * t) * clamp(.25 + t * 7) ** .6 * clamp((1 - t) * 9 + .12), 30, 10, .52, p => V(p.x * .35, .10, 1)) : strand(pts, t => (look.age === 2 ? .0040 : .0037) * (1 - .62 * t) * clamp(.25 + t * 7) ** .6 * clamp((1 - t) * 9 + .12), 28, 9), mats.brow); g.add(b); brows.push(b);
    if (!covered && look.ears === 'hoops') g.add(mesh(new THREE.TorusGeometry(.0088, .0013, 10, 36), mats.gold, s * .0880, -.0415, -.0070).rotateY(.35 * s)); if (!covered && look.ears === 'studs') g.add(mesh(sph, mats.gold, s * .0905, -.0285, -.0050, .0034));
    if (man && look.age) { const fine = look.age === 2 ? 1 : .7; for (const [x0, y0, x1, y1] of [[.0545, .0020, .0625, .0062], [.0550, -.0030, .0635, -.0034], [.0540, -.0078, .0615, -.0126]]) g.add(mesh(strand([onF(s * x0, y0, .0001), onF(s * (x0 + x1) / 2, (y0 + y1) / 2 + .0006, .0001), onF(s * x1, y1, .0001)], t => .00062 * fine * sin(PI * clamp(t * .9 + .05)), 8, 5), mats.line)); }
  }
  if (man && look.age === 2) for (const [y, w, r] of [[.0480, .034, .00070], [.0580, .038, .00074], [.0680, .032, .00062]]) g.add(mesh(strand(Array.from({ length: 9 }, (_, i) => { const x = (i / 8 * 2 - 1) * w; return onF(x, y + .0022 * cos(x / w * 2.8) - .0010, .0001); }), t => r * sin(PI * clamp(t * .94 + .03)) ** .6, 30, 5), mats.line));

  /* mouths: a closed smile is sculpted, the others are laid over it */
  const lipZ = (x, y) => z(x * .985, y) + .0004 + .0011 * smooth(.014, .026, Math.abs(x)), patch = (f, mat, lift, K = 6, N = 48) => { const out = Array.from({ length: N }, (_, i) => f(i / N * TAU)), cx = out.reduce((a, q) => a + q[0], 0) / N, cy = out.reduce((a, q) => a + q[1], 0) / N, P = [], I = []; for (let j = 0; j <= K; j++) for (const o of out) { const t = j / K, x = cx + (o[0] - cx) * t, y = cy + (o[1] - cy) * t; P.push(x, y, lipZ(x, y) + lift); } for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; I.push(a, a + N, b, b, a + N, b + N); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setIndex(I); q.computeVertexNormals(); return mesh(q, mat); };
  const mouth = { smile: new THREE.Group(), laugh: new THREE.Group(), blow: new THREE.Group() }, ring = (f, r, m, lift, n = 44) => tube(Array.from({ length: n }, (_, i) => { const [x, y] = f(i / n * TAU); return V(x, y, lipZ(x, y) + lift); }), r, m, n * 2, true);
  const lipsOf = (w, top, drop, up) => { const e = x => Math.sqrt(Math.max(0, 1 - (x / w) ** 2)), base = x => -.0615 + up * (x / w) ** 2; return { w, hi: x => base(x) + top * e(x), lo: x => base(x) - drop * e(x), ring: a => { const x = cos(a) * w; return [x, base(x) + (sin(a) > 0 ? top : -drop) * e(x)]; } }; };
  const fill = (w, hi, lo, mat, lift, n = 36, m = 5) => { const P = [], I = []; for (let i = 0; i <= n; i++) { const x = -cos(i / n * PI) * w, a = hi(x), b = Math.min(a, lo(x)); for (let j = 0; j <= m; j++) { const y = a + (b - a) * j / m; P.push(x, y, lipZ(x, y) + lift); } } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setIndex(I); q.computeVertexNormals(); return mesh(q, mat); };
  const beard = BEARD[look.beard] || {}, bearded = !!beard.b, lr = man ? .0016 : .0020, make = (q, m, cut, tongue) => { q.add(fill(m.w, m.hi, m.lo, mats.dark, .0020), fill(m.w * .95, x => m.hi(x) - .0003, x => Math.max(m.lo(x) + .0004, m.hi(x) - cut), mats.teeth, .0028), ring(m.ring, lr, mats.lip, .0018)); if (tongue) q.add(patch(a => [cos(a) * .0145, (bearded ? -.0718 : -.0785) + sin(a) * .0040], mats.tongue, .0026)); };
  make(mouth.smile, lipsOf(.0305, .0008, .0100, .0100), .0076); make(mouth.laugh, lipsOf(.0295, .0022, bearded ? .0145 : .0230, .0088), .0074, true);
  const pucker = a => [cos(a) * .0060, -.0630 + sin(a) * .0055]; mouth.blow.add(patch(pucker, mats.dark, .0026), ring(a => { const [x, y] = pucker(a); return [x * 1.35, -.0630 + (y + .0630) * 1.35]; }, .0032, mats.lip, .0022, 24));
  Object.values(mouth).forEach(m => g.add(m));

  /* hair, unless a headscarf covers it */
  const line = hairline(look.sex, look.age), hat = ['cap', 'back', 'beanie'].includes(look.wear), hair = covered ? null : makeHair({ sex: look.sex, age: look.age, color: HAIR[look.hairC], style: look.hair, cap: hat, skin: headSkin(geo, D, p => p.y > -.075 && (p.z < .02 || p.y > .02), 3, p => { const [a, e] = polar(p); return Math.abs(e - line(a)) < .055 ? .0026 : .0075; }) }); if (hair) g.add(hair.group);

  /* facial hair: a second skin lifted off the first */
  if (look.beard !== 'none' && (beard.t || beard.b)) {
    let sd = 3; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647, want = p => { const [t, b] = growth(p.x, p.y, p.z); return beard.b ? Math.max(t, b * (beard.keep ? beard.keep(Math.abs(p.x)) : 1)) : t; }, keepers = [], src = headSkin(geo, D, p => p.z > -.045 && p.y < .05 && want(p) > .001, 1);
    const G = coat(src, (p, n) => {
      const [t, b0] = growth(p.x, p.y, p.z), u = Math.abs(p.x), b = beard.b ? b0 * (beard.keep ? beard.keep(u) : 1) : 0, chin = smooth(.052, .012, u) * smooth(-.066, -.100, p.y) * smooth(-.01, .03, p.z), hb = (beard.b || 0) * mix(.45, 1, smooth(.074, .050, u)) * mix(.6, 1, smooth(-.020, -.055, p.y)) + (beard.chin || 0) * chin, ang = Math.atan2(p.x, p.z + .02), comb = 1 + .16 * sin(ang * 58 + 2.4 * sin(p.y * 210)) + .10 * sin(ang * 31 + p.y * 160);
      const h = Math.max(t * (beard.t || 0) * (1 - .35 * smooth(.020, .034, u)), b * hb) * comb, m = Math.max(t, b), lift = h * smooth(.05, .75, m) - .0011 * (1 - smooth(.10, .55, m)), s = mix(.72, 1.03, smooth(.0, .8, m)) * mix(.80, 1, smooth(-.125, -.085, p.y)); if (beard.locks && b > .92 && p.y < -.060) keepers.push([p.clone().addScaledVector(n, lift), n, chin]); return [lift, ang * 1.9, p.y * 9, hairC.r * s, hairC.g * s, hairC.b * s];
    }); mats.beard = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .78, envMapIntensity: .5, map: fibres() });
    g.add(mesh(G, mats.beard)); mats.whisker = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .62, envMapIntensity: .6, map: fibres() }); const tips = new Locks(), tn = () => hairC.clone().multiplyScalar(.86 + .26 * rnd()), thick = t => clamp(.55 + t * 4) * (1 - .86 * clamp((t - .35) / .65) ** 1.5);
    if (beard.locks) { const long = look.beard === 'long', n = long ? 190 : 130; for (let i = 0; i < n; i++) { const [p, nn, chin] = keepers[Math.floor(rnd() * keepers.length)] || []; if (!p) break; const L = (.0090 + .0090 * chin) * (long ? 1 + 2.6 * chin ** 1.4 : 1) * mix(.75, 1.15, rnd()), a = p.clone().addScaledVector(nn, -.0026), end = a.clone().add(V(-p.x * (long ? .62 : .25) * chin + nn.x * .0030, -L, nn.z * .0030 + (long ? .010 : .002) * chin)), ph = rnd() * TAU, m = q => a.clone().lerp(end, q).addScaledVector(nn, .0036 * sin(PI * (.12 + .80 * q))).add(V(.0016 * sin(ph + q * 5) * q, 0, 0)); tips.lock([m(0), m(.25), m(.5), m(.75), m(1)], { w: (long ? .0058 : .0048) * mix(.8, 1.15, rnd()), h: .0030, prof: thick, seg: 8, side: 6, tone: tn(), out: () => nn.clone().add(V(0, .3, 0)) }); } }
    if (look.beard === 'handle') for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const o = i * .0010; tips.lock([onL(s * .004, -.0462 - o, .0036), onL(s * .018, -.0478 - o, .0050), onL(s * .033, -.0498 - o * .5, .0048), onL(s * .0455, -.0465, .0062).add(V(0, o * .4, 0)), onL(s * .0525, -.0388 + o * .4, .0090), onL(s * .0495, -.0322 + o * .3, .0118), onL(s * .0450, -.0330 + o * .3, .0125)], { w: .0036, h: .0028, prof: t => clamp(.6 + 2 * t) * (1 - .88 * t ** 1.3), seg: 30, side: 7, tone: tn(), out: () => V(0, .25, 1) }); }
    if (look.beard === 'tache' || beard.locks) for (const s of [1, -1]) for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const x = .0016 + i * .0036 + r * .0016; tips.lock([onL(s * x, -.0468 - .03 * x + r * .0010, .0030), onL(s * (x + .0040), lipTop(x) + .0066, .0060), onL(s * (x + .0080), lipTop(x + .006) + .0022 + r * .0012, .0044)], { w: .0032, h: .0022, prof: t => clamp(.6 + 3 * t) * (1 - .75 * t ** 2), seg: 8, side: 6, tone: tn(), out: () => V(0, .2, 1) }); }
    if (tips.n) g.add(mesh(tips.geometry(), mats.whisker));
  }

  /* glasses */
  if (look.glasses !== 'none') {
    const gl = new THREE.Group(), K = look.glasses, sg = v => Math.sign(v), pw = (v, e) => sg(v) * Math.abs(v) ** e, zf = man ? .0965 : .0945;
    const shape = { round: a => [.0262 * cos(a), .0262 * sin(a)], square: a => [.0288 * pw(cos(a), .52) * (1 + .05 * sin(a)), .0212 * pw(sin(a), .55)], brow: a => [.0278 * pw(cos(a), .62) * (1 + .05 * sin(a)), .0218 * pw(sin(a), sin(a) > 0 ? .55 : .85)], aviator: a => { const c = cos(a), q = sin(a); return [.0282 * c * (1 + .08 * q) - .0030 * Math.max(0, -q), .0246 * pw(q, .85) - .0030 - .0030 * Math.max(0, -q) * Math.max(0, c)]; }, cat: a => { const c = cos(a), q = sin(a); return [.0292 * pw(c, .78) * (1 + .13 * q), .0180 * pw(q, .85) - .0010 + .0190 * Math.max(0, c) ** 2.2 * Math.max(0, q + .15)]; } }[K];
    if (shape) {
      const thin = K === 'aviator', rr = thin ? .0014 : K === 'square' ? .0029 : K === 'brow' ? .0013 : .0026;
      for (const s of [1, -1]) {
        const r = new THREE.Group(); r.position.set(s * .0322, -.0010, zf); r.rotation.set(-.06, s * .16, 0); const pts = Array.from({ length: 56 }, (_, i) => { const [x, y] = shape(i / 56 * TAU); return V(s * x, y, 0); }); r.add(tube(pts, rr, K === 'brow' ? mats.gold : mats.frame, 96, true, 9));
        const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, p.y))), lens = mesh(new THREE.ShapeGeometry(sh), mats.lens); lens.castShadow = false; r.add(lens); if (K === 'brow') r.add(mesh(strand(Array.from({ length: 17 }, (_, i) => { const [x, y] = shape(PI * (.02 + .96 * i / 16)); return V(s * x * 1.02, y + .0008, .0006); }), t => .0046 * sin(PI * clamp(t * .86 + .07)) ** .45, 40, 9), mats.frame));
        const gleam = tube([V(-.0150, .0050, .0008), V(-.0112, .0122, .0008), V(-.0040, .0150, .0008)], .0007, mats.glint, 12, false, 5); gleam.castShadow = false; r.add(gleam); gl.add(r); const ty = K === 'cat' ? .0165 : K === 'brow' || K === 'square' ? .0100 : .0030; gl.add(tube([V(s * .0590, ty, zf - .0055), V(s * .0735, ty * .7 + .0030, .0640), V(s * .0850, .0060, .0200), V(s * .0885, .0010, -.0120), V(s * .0870, -.0130, -.0220)], thin ? .0013 : .0021, mats.frame, 30));
      } gl.add(tube([V(-.0070, .0050, zf + .0030), V(0, .0078, zf + .0052), V(.0070, .0050, zf + .0030)], thin ? .0013 : .0024, K === 'brow' ? mats.gold : mats.frame, 12)); if (thin) gl.add(tube([V(-.0125, .0185, zf + .0015), V(0, .0195, zf + .0040), V(.0125, .0185, zf + .0015)], .0012, mats.frame, 12));
    } else { // one curved shield for sport
      const Z = x => zf + .0040 - 4.6 * x * x - 260 * x ** 4, top = x => .0225 - 1.2 * x * x, low = x => -.0215 + .0085 * Math.exp(-((x / .010) ** 2)) + 2.6 * x * x, w = .0690, lens = mesh(sheet(48, 10, (u, v) => { const x = (u * 2 - 1) * w; return V(x, mix(low(x), top(x), v), Z(x) + .0030 * sin(PI * v)); }), mats.lens); lens.castShadow = false; if (!dark) mats.lens.opacity = .22; gl.add(lens);
      const edge = f => Array.from({ length: 25 }, (_, i) => { const x = (i / 12 - 1) * w; return V(x, f(x), Z(x)); }); gl.add(mesh(strand(edge(top), t => .0034 * sin(PI * clamp(t * .9 + .05)) ** .3, 60, 9), mats.frame), mesh(strand(edge(low), t => .0012, 60, 6), mats.frame)); const gleam = tube([V(.0200, .0150, Z(.02) + .0040), V(.0330, .0145, Z(.033) + .0040), V(.0440, .0125, Z(.044) + .0040)], .0011, mats.glint, 12, false, 5); gleam.castShadow = false; gl.add(gleam);
      for (const s of [1, -1]) gl.add(mesh(strand([V(s * w, .0110, Z(w)), V(s * .0790, .0095, .0450), V(s * .0870, .0070, .0150), V(s * .0890, .0010, -.0150), V(s * .0875, -.0090, -.0240)], t => .0034 * (1 - .3 * t), 30, 8), mats.frame));
    } g.add(gl);
  }

  /* on the head */
  let clip = null; const W = look.wear, sleek = ['updo', 'pony', 'bun', 'braid', 'boxer', 'knot', 'slick'].includes(look.hair);
  if (W === 'band') {
    const ring = headSkin(geo, D, p => p.y > -.045 && p.y < .085 && Math.abs(p.x) < .0815, 0).P.map(p => p.clone().sub(C)), reach = d => { let r = 0, w = 0; for (const p of ring) { const l = p.length(), c = p.dot(d) / l; if (c > .994) { const k = (c - .994) ** 2; r += l * k; w += k; } } return w ? r / w : .085; }, lift = look.hair === 'none' || look.hair === 'buzz' ? .0030 : .0060, bp = Array.from({ length: 72 }, (_, i) => { const a = i / 72 * TAU; if (sleek) { const q = V(sin(a) * .97, .40 + .30 * cos(a), cos(a) * .94).normalize(); return on(q, 0, look.hair === 'updo' ? 1.088 : 1.080); } const d = dirA(a, .13 + .245 * cos(a)); return d.multiplyScalar(reach(d) + lift).add(C); }), c = curve(bp, true), strip = new THREE.TubeGeometry(c, 144, sleek ? .0078 : .0105, 10, true), p = strip.attributes.position;
    for (let i = 0; i <= 144; i++) { const o = c.getPointAt(i / 144 % 1), n = o.clone().sub(C).normalize(); for (let j = 0; j <= 10; j++) { const q = i * 11 + j, v = V().fromBufferAttribute(p, q).sub(o), h = v.dot(n); v.addScaledVector(n, -h * (sleek ? .72 : .78)).add(o); p.setXYZ(q, v.x, v.y, v.z); } } strip.computeVertexNormals(); g.add(mesh(strip, mats.band));
  }
  if (hat) {
    const hatG = new THREE.Group(), bean = W === 'beanie', flip = W === 'back', rim = a => (bean ? .03 + .20 * cos(a) : flip ? .135 - .175 * cos(a) : .085 + .190 * cos(a)), lift = bean ? .0090 : .0105, dome = (a, t, extra = 0) => { const e = mix(rim(a), PI / 2, t); return on(dirA(a, e), lift + extra + (bean ? .012 * t * t : .0062 * sin(PI * t * .5)) + (bean ? .0009 * cos(a * 56) * (1 - t ** 3) : 0)); };
    hatG.add(mesh(sheet(bean ? 224 : 72, 22, (u, t) => dome(-u * TAU, t), true), mats.wear));
    if (bean) hatG.add(mesh(sheet(224, 12, (u, t) => { const a = -u * TAU, k = t * 1.0, e = rim(a) - .055 + .36 * k; return on(dirA(a, e), lift + .0052 * sin(PI * clamp(.08 + .84 * k)) ** .4 + .0011 * cos(a * 56)); }, true), mats.wear), mesh(sph, mats.wear, 0, C.y + .0845 + .0225, C.z, .0001));
    else {
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + PI / 6; hatG.add(tube(Array.from({ length: 9 }, (_, j) => dome(a, j / 8 * .98, .0002)), .0006, mats.seam, 20, false, 5)); } hatG.add(mesh(sph, mats.seam, 0, C.y + .0845 + .0172, C.z, .0055, .0022, .0055)); hatG.add(mesh(new THREE.TubeGeometry(curve(Array.from({ length: 60 }, (_, i) => dome(i / 60 * TAU, .012, -.0004)), true), 120, .0016, 7, true), mats.seam));
      const br = (u, t, o) => { const a = (u * 2 - 1) * 1.04, p = dome(a, .010), L = .066 * Math.sqrt(Math.max(0, 1 - (a / 1.04) ** 2)) ** .9, x = p.x * (1 + .10 * t); return V(x, p.y - (.010 + 2.9 * x * x) * t * Math.min(1, L / .030) + o, p.z + t * L); }; hatG.add(mesh(sheet(40, 10, (u, t) => br(1 - u, t, .0010)), mats.wear), mesh(sheet(40, 10, (u, t) => br(u, t, -.0012)), mats.seam), tube(Array.from({ length: 33 }, (_, i) => br(i / 32, 1, 0)), .0013, mats.wear, 64, false, 6));
      for (const [x, w, h] of [...[-2, -1, 0, 1, 2].map(i => [i * .0092, .0096, .0019]), ...[-1, 1].flatMap(s => [[s * .0145, .0030, .0140], [s * .0184, .0026, .0094]])]) { const a = x / .088, b = mesh(new THREE.BoxGeometry(w, h, .0022), mats.logo); b.position.copy(dome(a, .30, .0008)); b.quaternion.setFromUnitVectors(V(0, 0, 1), V(sin(a), .38, cos(a)).normalize()); hatG.add(b); } // a small barbell on the front
    }
    if (flip) { hatG.rotation.y = PI; hatG.position.z = 2 * C.z; } g.add(hatG); const s = flip ? -1 : 1, a = dome(0, 0), b = dome(PI, 0), n = V(0, b.z - a.z, a.y - b.y).multiplyScalar(-1).normalize(); n.z *= s; if (n.y < 0) n.negate(); clip = { n: n.clone().negate(), p: V(0, a.y + .0050, flip ? 2 * C.z - a.z : a.z) }; // hair above this plane is under the hat
    if (hair) { const pl = clip.plane = new THREE.Plane(); for (const m of Object.values(hair.mats)) { m.clippingPlanes = [pl]; m.clipShadows = true; } }
  }

  const nm = new THREE.Matrix3(), wp = V(), wn = V(); let shown = 'smile';
  return {
    g, mats, hair, growth: look.beard !== 'none' ? p => { const [t, b] = growth(p.x, p.y, p.z), q = beard.tint ?? 0; return Math.max(t * (beard.t || look.beard === 'stubble' ? Math.max(q, .35) : 0), beard.b || look.beard === 'stubble' ? b * (beard.keep ? beard.keep(Math.abs(p.x)) : 1) * Math.max(q, .35) : 0); } : null, hairColor: hairC,
    setMouth(m) { shown = m; for (const q in mouth) mouth[q].visible = q === m; },
    eyes(o, squeeze) { const c = squeeze ? 1 : clamp(1 - o); for (const e of eyes) { e.up.rotation.x = -.13 + .86 * c; e.lo.rotation.x = PI + .14 - .12 * c; } },
    look(x, y) { for (const e of eyes) e.ball.rotation.set(-y, x, 0); }, brows(q) { for (const b of brows) b.position.y = q; },
    /** Long hair and the hat's cut follow the head: W is the world matrix of g. */
    follow(Wm, Q, dt, balls) { if (clip?.plane) { nm.getNormalMatrix(Wm); wp.copy(clip.p).applyMatrix4(Wm); wn.copy(clip.n).applyMatrix3(nm).normalize(); clip.plane.setFromNormalAndCoplanarPoint(wn, wp); } hair?.update(Wm, Q, D.s, dt, balls); },
    dispose() { g.traverse(m => m.geometry?.dispose()); hair?.dispose(); Object.values(mats).forEach(m => m.dispose()); mats.eye.map?.dispose(); },
  };
}
