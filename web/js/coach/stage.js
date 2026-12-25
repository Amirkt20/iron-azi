// The gym floor she trains on: lights, rubber tiles, mat, camera and the play loop.
import * as THREE from '../../vendor/three.module.min.js';
import { createBody, loadKit } from './body.js';
import { build, wave, TAU } from './pose.js';
import { look as tidy, AZI } from './look.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const VIEWS = { // azimuth and elevation in degrees, distance, look-at height, aim along z
  front: { az: 24, el: 5, d: 3.5, y: .71 }, side: { az: 62, el: 5, d: 3.5, y: .71 }, half: { az: 40, el: 5, d: 3.5, y: .71 }, jump: { az: 22, el: 4, d: 4.0, y: .83 },
  floor: { az: 66, el: 12, d: 3.75, y: .32, z: .03 }, supine: { az: 66, el: 14, d: 3.55, y: .28, z: -.12 }, floorNear: { az: 58, el: 17, d: 3.3, y: .32, z: -.06 }, floorFront: { az: 34, el: 16, d: 3.2, y: .36 }, hero: { az: 14, el: 3, d: 3.9, y: .72 },
};

/** Black rubber with coloured flecks, as on a real gym floor. */
function rubber(size = 1024, flecks = 5200) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); g.fillStyle = '#35393d'; g.fillRect(0, 0, size, size); let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647, c = ['#4a4f55', '#2a2d30', '#5b6169', '#22252a', '#7d848c', '#a63236', '#3f4b5c'];
  for (let i = 0; i < flecks; i++) { g.fillStyle = c[Math.floor(r() ** 1.7 * c.length)]; g.globalAlpha = .35 + r() * .5; const x = r() * size, y = r() * size, w = 1 + r() * 4.2; g.beginPath(); g.ellipse(x, y, w, w * (.35 + r() * .5), r() * 3.1, 0, TAU); g.fill(); }
  g.globalAlpha = 1; g.strokeStyle = '#17191b'; g.lineWidth = 5; g.strokeRect(0, 0, size, size); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function matTexture() {
  const W = 1024, H = 1536, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.fillStyle = '#454a50'; g.fillRect(0, 0, W, H); let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() > .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'; g.fillRect(r() * W, r() * H, 3, 3); }
  g.strokeStyle = '#a81c22'; g.lineWidth = 12; g.strokeRect(38, 38, W - 76, H - 76); return (t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })(new THREE.CanvasTexture(cv));
}

export class Stage {
  static async open(canvas, o = {}) { const l = tidy(o.look || AZI); return new Stage(canvas, await loadKit(l), l, o); }
  constructor(canvas, kit, look, { bg = '#2b2f33', floor = true, view = 'front', shadow = 1024, dpr = 2, orbit = false, preserve = false, gym = null } = {}) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: bg === null, preserveDrawingBuffer: preserve, powerPreference: 'low-power' });
    r.setPixelRatio(Math.min(dpr, globalThis.devicePixelRatio || 1)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.outputColorSpace = THREE.SRGBColorSpace;
    const s = this.scene = new THREE.Scene(); if (bg) { s.background = new THREE.Color(bg); s.fog = new THREE.Fog(bg, 4.6, 8.5); }
    this.cam = new THREE.PerspectiveCamera(26, 1, .1, 30); this.view = { ...VIEWS[view] }; this.orbit = { az: 0, el: 0 };
    // soft boxes around her, only seen as reflections
    const env = new THREE.Scene(); env.background = new THREE.Color('#1c1f23'); const card = (c, i, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    card('#fff3e2', 7, -3, 4, 4, 3.4, 2.6); card('#dfeaff', 5, 5, 2.4, -1, 1.2, 4.5); card('#ffd2c4', 2.4, -5, 1.8, -2.6, 1.2, 4.5); card('#ffffff', 2.2, 0, 6, 0, 6, 3); card('#6b5f58', .9, 0, -4, 0, 9, 9);
    const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(env, .03).texture; s.environmentIntensity = .62; pm.dispose();
    s.add(new THREE.HemisphereLight('#e4ebf3', '#5a4a44', .85));
    const key = this.key = new THREE.DirectionalLight('#fff0dc', 3.1); key.position.set(-1.7, 3.3, 2.5); key.castShadow = true; key.shadow.mapSize.set(shadow, shadow); Object.assign(key.shadow.camera, { left: -1.35, right: 1.35, top: 1.5, bottom: -1.2, near: .5, far: 8 }); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 4; key.target.position.set(0, .45, 0); s.add(key, key.target);
    const dir = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); s.add(l); return l; }; dir('#ffe2d2', 1.5, -2.6, 1.6, -2.6); dir('#cfe2ff', 2.6, 2.7, 2.3, -2.2); dir('#ffe3d6', .55, 3, .9, 2.6);

    r.localClippingEnabled = true; this.body = createBody(kit, look); s.add(this.body.root);
    if (floor) {
      const t = rubber(); t.repeat.set(9, 9); const mk = (r, o) => { const f = new THREE.Mesh(new THREE.CircleGeometry(r, 72).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: .92, color: '#8d9197', ...o })); f.position.y = -.014; f.receiveShadow = true; return f; };
      this.floor = mk(7, {}); s.add(this.floor);
      if (gym) { const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'), k = q.createRadialGradient(128, 128, 40, 128, 128, 127); k.addColorStop(0, '#fff'); k.addColorStop(.45, '#fff'); k.addColorStop(1, '#000'); q.fillStyle = k; q.fillRect(0, 0, 256, 256); this.near = mk(2.0, { alphaMap: new THREE.CanvasTexture(c), transparent: true }); const uv = this.near.geometry.attributes.uv; this.near.material.map = t.clone(); this.near.material.map.repeat.set(9 * 2 / 7, 9 * 2 / 7); this.near.material.map.offset.set(.5 * 9 * (1 - 2 / 7), .5 * 9 * (1 - 2 / 7)); s.add(this.near); this.room = gym(); this.room.visible = false; s.add(this.room); }
      const m = this.mat = new THREE.Mesh(new THREE.BoxGeometry(1.16, .014, 1.86), [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshStandardMaterial(i === 2 ? { map: matTexture(), roughness: .86 } : { color: '#2a2e33', roughness: .9 }))); m.position.set(0, -.007, 0); m.receiveShadow = true; s.add(m);
    } else { const m = new THREE.Mesh(new THREE.CircleGeometry(2, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .42 })); m.receiveShadow = true; s.add(m); }
    this.t = 0; this.frames = 0; this.speed = 1; this.move = null; this.time = 0; this.running = false; this.props = new Map(); if (orbit) this.enableOrbit(canvas); this.pose(0);
  }
  /** Dresses the coach again; the pose, the camera and the room stay. */
  async setLook(l) { const x = tidy(l), n = this.wish = {}, kit = await loadKit(x); if (this.wish !== n || this.gone) return false; const old = this.body; this.body = createBody(kit, x); this.scene.add(this.body.root); this.scene.remove(old.root); old.dispose(); this.pose(this.t); if (!this.running) this.render(); return true; }
  enableOrbit(cv) {
    let last = null; cv.style.touchAction = 'pan-y'; cv.style.cursor = 'grab';
    cv.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; this.goal = null; this.held = true; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
    cv.addEventListener('pointermove', e => { if (!last) return; this.orbit.az -= (e.clientX - last[0]) * .5; this.orbit.el = Math.min(60, Math.max(-6, this.orbit.el + (e.clientY - last[1]) * .3)); last = [e.clientX, e.clientY]; if (!this.running) this.render(); });
    const up = () => { last = null; this.held = false; cv.style.cursor = 'grab'; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  /** Photographs the room from the current camera, softens it like a lens would, and uses it as the backdrop. */
  backdrop(blur = 6, dim = .78) {
    const hide = [this.body.root, this.mat, this.near], c = this.r.domElement, s = this.scene, fog = s.fog; s.background = new THREE.Color('#14161a'); s.fog = null; this.room.visible = true; this.floor.visible = true; hide.forEach(o => { o.visible = false; }); this.room.rotation.y = this.view.az * Math.PI / 180 - .10; this.render();
    const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d'), px = blur * c.height / 720, e = blur * 3; g.imageSmoothingQuality = 'high';
    if ('filter' in g) { g.filter = `blur(${px}px)`; g.drawImage(c, -e, -e, c.width + 2 * e, c.height + 2 * e); g.filter = 'none'; } else { let a = c; for (let k = 2; k <= Math.max(2, px * 1.6); k *= 2) { const b = document.createElement('canvas'); b.width = Math.max(8, c.width / k); b.height = Math.max(8, c.height / k); const q = b.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(a, 0, 0, b.width, b.height); a = b; } g.drawImage(a, -e, -e, c.width + 2 * e, c.height + 2 * e); } g.fillStyle = `rgba(12,13,15,${1 - dim})`; g.fillRect(0, 0, o.width, o.height);
    hide.forEach(p => { p.visible = true; }); this.room.visible = false; this.floor.visible = false; s.background?.dispose?.(); const t = new THREE.CanvasTexture(o); t.colorSpace = THREE.SRGBColorSpace; s.background = t; s.fog = fog && null; return o;
  }
  setMove(move) { this.move = move; this.t = 0; this.view = { ...VIEWS.front, ...(typeof move?.view === 'string' ? VIEWS[move.view] : move?.view) }; this.orbit = { az: 0, el: 0 }; for (const p of this.props.values()) p.visible = false; if (move?.prop) this.prop(move.prop).visible = true; if (this.room) this.backdrop(); }
  prop(kind) {
    if (this.props.has(kind)) return this.props.get(kind); const g = new THREE.Group(), box = (w, h, d, x, y, z, col, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: .6, ...o })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    if (kind === 'chair') { box(.62, .055, .24, 0, .365, -.36, '#24272b', { roughness: .45 }); box(.62, .012, .24, 0, .333, -.36, '#d3262b'); for (const x of [-.25, .25]) { box(.034, .325, .034, x, .165, -.30, '#aab1b9', { metalness: .8, roughness: .35 }); box(.034, .325, .034, x, .165, -.42, '#aab1b9', { metalness: .8, roughness: .35 }); box(.040, .02, .30, x, .010, -.36, '#aab1b9', { metalness: .8, roughness: .35 }); } }
    this.scene.add(g); this.props.set(kind, g); return g;
  }
  pose(t, dt = null) { const P = this.move ? this.move.pose(t, this.time) : build({ breath: Math.sin(this.time * 2) }); if (P.eyes === undefined) { const b = (this.time * .27) % 1; P.eyes = b > .965 ? .1 : 1; } this.body.set(P, dt); }
  size(w, h) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  render() {
    const v = this.view, az = (v.az + this.orbit.az) * Math.PI / 180, el = (v.el + this.orbit.el) * Math.PI / 180, d = v.d * Math.max(1, this.cam.aspect < 1 ? 1 / this.cam.aspect : 1), at = V(v.x || 0, v.y, v.z || 0);
    this.cam.position.set(at.x + Math.sin(az) * Math.cos(el) * d, at.y + Math.sin(el) * d, at.z + Math.cos(az) * Math.cos(el) * d); this.cam.lookAt(at); this.r.render(this.scene, this.cam); this.frames++;
  }
  /** Moves the camera there smoothly while the coach is moving. */
  fly(v) { this.goal = { x: 0, z: 0, ...v }; this.orbit.az %= 360; if (this.orbit.az > 180) this.orbit.az -= 360; if (this.orbit.az < -180) this.orbit.az += 360; if (!this.running) { Object.assign(this.view, this.goal); this.goal = null; this.orbit = { az: 0, el: 0 }; this.render(); } }
  frame(t, time = t * (this.move?.sec || 2.4)) { this.time = time; this.pose(t); this.render(); }
  play() {
    if (this.running) return; this.running = true; let last = performance.now();
    const loop = now => { if (!this.running) return; this.raf = requestAnimationFrame(loop); if (now - last < 30) return; const dt = Math.min(.1, (now - last) / 1000) * this.speed; last = now; if (this.goal) { const k = 1 - Math.exp(-dt / Math.max(.2, this.speed) * 7), v = this.view; let far = 0; for (const q in this.goal) { const d = this.goal[q] - (v[q] || 0); v[q] = (v[q] || 0) + d * k; far = Math.max(far, Math.abs(d)); } if (!this.held) { this.orbit.az *= 1 - k; this.orbit.el *= 1 - k; } if (far < .002 && Math.abs(this.orbit.az) < .2) this.goal = null; } this.time += dt; this.t = (this.t + dt / (this.move?.sec || 2.4)) % 1; this.pose(this.t, dt); this.render(); }; this.raf = requestAnimationFrame(loop);
  }
  pause() { this.running = false; cancelAnimationFrame(this.raf); }
  dispose() { this.gone = true; this.pause(); this.body.dispose(); this.r.dispose(); }
}
export { wave };
