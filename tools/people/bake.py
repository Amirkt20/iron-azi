# python3 bake.py -> web/media/coach/{core,f,m}.json and one file per garment. Every mesh carries its bones, soft shading, and how it changes with muscle and age.
import base64, json, os, sys, time; import hand as HA, shoe as SH; from figure import *
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/media/coach/'); T0 = time.time(); os.makedirs(OUT, exist_ok=True); r6 = lambda a: np.round(a, 6).tolist()
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
CLAV, SHH, UPR, ELH, FOR, WRI, HPH, THI, KNH, SHI, BIC, QUA, CAL = range(13); SIDE = lambda s, b: 6 + 13 * s + b  # 0 pelvis, 1-2 spine, 3 chest, 4 neck, 5 head, then 13 per side

def weights(f, v, top=False):  # top: a shirt hangs from the hips, it does not follow a raised knee
    S, E = f.S, f.E; n = len(v); Wt = np.zeros((n, 32)); m = ab(v); y = v[:, 1]; sd = (v[:, 0] < 0).astype(int); dx = S[0] - .152
    st = [(.715, 0), (.780, 1), (.845, 2), (.905, 3), (1.062, 3), (1.120, 4), (1.165, 5)]; T = np.zeros((n, 32)); yy = y + np.where(y > 1.0, -v[:, 2] * .55 - .11 * smooth(.040, .072, m[:, 0]) * (y < 1.135), 0); yy = np.where(y > 1.0, np.maximum(yy, 1.0), yy)
    for (a, i), (b, j) in zip(st, st[1:]): k = smooth(a, b, yy) if a > 1 else np.clip((yy - a) / (b - a), 0, 1); on = (yy >= a) & (yy < b); T[on, i] += 1 - k[on]; T[on, j] += k[on]
    T[yy < .715, 0] = 1; T[yy >= 1.165, 5] = 1
    c = smooth(.040, .125 + dx, m[:, 0]) * smooth(.915, 1.010, y) * (y < 1.15); keep = T[:, 3] * c; T[:, 3] -= keep   # collarbone and shoulder blade follow a raised arm a little
    for s in (0, 1): T[sd == s, SIDE(s, CLAV)] += keep[sd == s]
    dT, dA = F(f.fT, v), F(f.fA, v); put = lambda b, w: [np.add.at(Wt, (np.arange(n)[sd == s], SIDE(s, b)), w[sd == s]) for s in (0, 1)]
    q = m - S; al = q @ du; wa = smooth(-.022, .026, dT - dA) * smooth(-.055, .010, al + .25 * q[:, 1]); wa = np.where((al > .085) & (dA < dT), np.maximum(wa, smooth(.085, .12, al)), wa); wa = np.where(y < .80, np.where(np.abs(v[:, 0]) > .25, 1, 0), wa)
    e = m - E; t = e @ nrm(du + df); w = .042; up = 1 - smooth(-w, .004, t); fo = smooth(-.004, w, t); half = 1 - up - fo; sh = 1 - smooth(-.030, .078, al); fl = np.clip((m - E) @ df / .225, 0, 1); tw = smooth(.30, .98, fl)
    bi = np.exp(-(((m - at(S, Ru, 0, -.004, .148, .017)) @ Ru.T / [.032, .050, .030]) ** 2).sum(1)) * .85
    put(SHH, wa * up * sh); put(UPR, wa * up * (1 - sh) * (1 - bi)); put(BIC, wa * up * (1 - sh) * bi); put(ELH, wa * half); put(FOR, wa * fo * (1 - tw)); put(WRI, wa * fo * tw)
    far = (1 - np.clip(wa, 0, 1)) * (np.abs(v[:, 0]) < .25); h = m - H; ln = -(h @ Rt[1]) + h[:, 2] * .55; wl = smooth(-.085, .000, ln) * smooth(-.012, .018, v[:, 0] * np.where(sd, -1, 1) + .012) * far * (0 if top else 1 - smooth(.722, .760, y)); k = m - K; tk = k @ nrm(dt + ds); w = .050; th = 1 - smooth(-w, .004, tk); si = smooth(-.004, w, tk); kh = 1 - th - si; hp = 1 - smooth(.005, .105, ln)
    qu = np.exp(-(((m - at(H, Rt, 0, .008, -.150, .034)) @ Rt.T / [.050, .085, .036]) ** 2).sum(1)) * .8; ca = np.exp(-(((m - at(K, Rs, 0, 0, -.082, -.022)) @ Rs.T / [.040, .050, .028]) ** 2).sum(1)) * .8
    put(HPH, wl * th * hp); put(THI, wl * th * (1 - hp) * (1 - qu)); put(QUA, wl * th * (1 - hp) * qu); put(KNH, wl * kh); put(SHI, wl * si * (1 - ca)); put(CAL, wl * si * ca)
    Wt += T * (1 - np.clip(wa, 0, 1))[:, None] * (1 - np.clip(wl, 0, 1))[:, None]
    o = np.argsort(-Wt, 1)[:, :4]; w4 = np.take_along_axis(Wt, o, 1); w4 /= w4.sum(1, keepdims=True); q8 = np.round(w4 * 255).astype(int); q8[:, 0] += 255 - q8.sum(1); return o.astype(np.uint8), q8.astype(np.uint8)
def follow(v, a, b, steps=7):  # where a point of surface a goes when the figure becomes b
    want = a(v); p = v.copy()
    for _ in range(steps): p = p - grad(b, p) * np.clip(b(p) - want, -.01, .01)[:, None]
    return p
def pack(v, f, n, ao, bw=None, delta=None, young=None, mask=None):
    """young: (count, positions, normals) for the first vertices, which belong to the head"""
    lo, hi = v.min(0), v.max(0); d = dict(n=len(v), lo=r6(lo), hi=r6(hi), p=b64(np.round((v - lo) / (hi - lo) * 65535).astype(np.uint16)), m=b64(np.round(n * 127).astype(np.int8)), a=b64(np.round(np.clip(ao, 0, 1) * 255).astype(np.uint8)), i=b64(f.astype(np.uint16)))
    if bw is not None: d.update(b=b64(bw[0]), w=b64(bw[1]))
    if delta is not None: s = max(1e-6, float(np.abs(delta).max())); d.update(ds=round(s, 6), d=b64(np.round(delta / s * 127).astype(np.int8)))
    if young is not None: k, y, yn, ya = young; e = y - v[:k]; s = max(1e-6, float(np.abs(e).max())); d.update(yk=int(k), ys=round(s, 6), y=b64(np.round(e / s * 127).astype(np.int8)), yn=b64(np.round(yn * 127).astype(np.int8)), ya=b64(np.round(np.clip(ya, 0, 1) * 255).astype(np.uint8)))
    if mask is not None: d['k'] = b64(mask.astype(np.uint8))
    return d
def zoom(S=2.4, a=1.075, b=1.165):  # makes the head larger while triangles are shared out, so the face gets more of them
    ys = np.linspace(0, 1.5, 3001); k = 1 + (S - 1) * smooth(a, b, ys); Y = np.concatenate([[0], np.cumsum((k[1:] + k[:-1]) / 2 * np.diff(ys))])
    def go(v): s = np.interp(v[:, 1], ys, k); return np.stack([v[:, 0] * s, np.interp(v[:, 1], ys, Y), v[:, 2] * s], 1)
    def back(w): y = np.interp(w[:, 1], Y, ys); s = np.interp(y, ys, k); return np.stack([w[:, 0] / s, y, w[:, 2] / s], 1)
    return go, back
def order(v, f, first):  # head vertices first
    o = np.argsort(~first, kind='stable'); inv = np.empty(len(o), int); inv[o] = np.arange(len(o)); return v[o], inv[f], int(first.sum())
NF = dict(crop=5000, tank=6000, tee=7500, long=10000, tights=11000, shorts=5500, joggers=11000, scarf=7500); FINE = dict(trim=(.0014, 9000), band=(.0018, 3400), stripe=(.0018, 3200), cuff=(.0018, 1200))
def main(only=None):
    TOPS, BOTS = dict(f=['crop', 'tank', 'tee', 'long'], m=['tank', 'tee', 'long']), ['tights', 'shorts', 'joggers']; BITS = ['crop', 'tank', 'tee', 'long', 'tights', 'shorts', 'joggers', 'scarf']; tris = {}
    for sex in 'fm':
        f, big, slim, yng = [Fig(sex, b, o).ready() for b, o in ((0, 1), (1, 1), (-1, 1), (0, 0))]; G, GB, GS, GY = [clothes(x) for x in (f, big, slim, yng)]
        for g, x in ((G, f), (GB, big), (GS, slim), (GY, yng)): g['scarf'] = scarf(x)
        gear = TOPS[sex] + BOTS + ['scarf']; build = lambda v, a, b, c: (follow(v, a, b) - follow(v, a, c)) / 2
        if not only or 'skin' in only:
            def cov(g, v):  # skin counts as covered only where the cloth really lies over it: a chin above a collar does not
                a = G[g]['area'](v); return a if g == 'scarf' else np.where((v[:, 1] > 1.128) | (G[g]['cloth'](v) > -.0004), .05, a - (.0040 if g in BOTS else 0))
            def never(q): out = np.abs(q[:, 0]) > .564; return out | (np.max([cov(g, q) for g in TOPS[sex]], 0) < -.0130) | (np.max([cov(g, q) for g in BOTS], 0) < -.0130)
            v, t = mesh(f.body, (-.57, .03, -.16), (.57, 1.40, .16), .0019, 36000, warp=zoom(), cull=never); bad = np.abs(f.body(v)) > .0030; t = t[~bad[t].any(1)]
            use = np.unique(t); inv = np.full(len(v), -1); inv[use] = np.arange(len(use)); v, t = v[use], inv[t]; v, t, k = order(v, t, v[:, 1] > 1.10); n = grad(f.body, v); ao = .42 + .58 * occlusion(f.body, v, n); y = follow(v[:k], f.body, yng.body)
            mask = np.zeros(len(v), int)
            for g in gear:  # a long triangle may have all its corners under the cloth and still cross the open neck: such a triangle keeps one corner
                d = cov(g, v); hid = d < -.0095; q = np.where(hid[t].all(1))[0]; ab_, bc, ca = [(v[t[q, i]] + v[t[q, j]]) / 2 for i, j in ((0, 1), (1, 2), (2, 0))]; far = np.max([cov(g, x) for x in (ab_, bc, ca, v[t[q]].mean(1))], 0) > -.0050; w = t[q[far]]; hid[w[np.arange(len(w)), d[w].argmax(1)]] = False; mask |= hid.astype(int) << BITS.index(g)
            D = dict(bits=BITS, tops=TOPS[sex], rest={q: r6(getattr(f, q)) for q in 'SEW'}, skin=pack(v, t, n, ao, weights(f, v), build(v, f.body, big.body, slim.body), (k, y, grad(yng.body, y), .42 + .58 * occlusion(yng.body, y, grad(yng.body, y))), mask)); tris['skin ' + sex] = (len(v), len(t))
            arms = lambda x: (lambda q: F(x.fA, q)); wr = g_wrap(f); w = lambda q: np.maximum(arms(f)(q) - .0036, wr(q)); v, t = mesh(w, (-.57, .66, -.06), (.57, .82, .11), .0022, 1200); D['wrap'] = pack(v, t, grad(lambda q: arms(f)(q) - .0036, v), np.ones(len(v)), weights(f, v), build(v, arms(f), arms(big), arms(slim)))
            so = lambda x: (lambda q: F(x.gL, q) - .0040); v, t = mesh(lambda q: np.maximum(so(f)(q), np.maximum(q[:, 1] - CUFF - .012, .040 - q[:, 1])), (-.17, .03, -.09), (.17, .13, .07), .0024, 1800); D['sock'] = pack(v, t, grad(so(f), v), .55 + .45 * occlusion(so(f), v, grad(so(f), v)), weights(f, v), build(v, so(f), so(big), so(slim)))
            m = 26; u, tt = np.meshgrid(np.linspace(-1, 1, m), np.linspace(-1, 1, m)); v = np.array([f.S + Ru.T @ np.array([-.085, .058 + b * .034, .008 + a * .030]) for a, b in zip(u.ravel(), tt.ravel())]); d = Ru.T @ np.array([1., 0, -.12])  # ink on the outside of the left shoulder
            for _ in range(50): v = v + d * F(f.fB, v)[:, None] * .9
            fb = lambda x: (lambda q: F(x.fB, q)); n = grad(fb(f), v); v = v + n * .0007; i = np.arange(m * m).reshape(m, m); t = np.concatenate([np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, :-1]], -1).reshape(-1, 3), np.stack([i[1:, :-1], i[:-1, 1:], i[1:, 1:]], -1).reshape(-1, 3)])
            if np.einsum('ij,ij->i', np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), n[t[:, 0]]).mean() < 0: t = t[:, ::-1]
            D['ink'] = pack(v, t, n, np.ones(len(v)), weights(f, v), build(v, fb(f), fb(big), fb(slim))); D['ink']['uv'] = np.round(np.stack([u.ravel() * .5 + .5, .5 - tt.ravel() * .5], 1), 4).ravel().tolist()
            gx, gy = np.linspace(0, .088, 23), np.linspace(-.120, .116, 49); X, Y = np.meshgrid(gx, gy); D['face'] = dict(x=[0, .088, 23], y=[-.120, .116, 49])  # how far forward the face reaches: lips, brows and glasses sit on it
            for key, x in (('old', f), ('young', yng)):
                z = np.full(X.shape, .13)
                for _ in range(60): z -= np.clip(F(x.fH, np.stack([X, Y, z], -1).reshape(-1, 3)).reshape(X.shape), -.01, .02) * .9
                D['face'][key] = np.round(np.clip(z, -.12, .13), 4).ravel().tolist()
            json.dump(D, open(OUT + sex + '.json', 'w'), separators=(',', ':')); print(sex, 'skin', tris['skin ' + sex], os.path.getsize(OUT + sex + '.json') // 1024, 'KB', round(time.time() - T0), 's', flush=True)
        for g in gear:
            if only and g not in only: continue
            D = {}
            for k, p in G[g]['parts'].items():
                h, nf = (.0028, NF[g]) if not k else FINE[k]; lo, hi = BOX[g]; c, area = G[g]['cloth'], G[g]['area']
                if not k and g not in BOTS: v, t = mesh(c, lo, hi, h, nf, cull=lambda q: area(q) > .0003)
                else: v, t = mesh(p, lo, hi, h, nf, cull=lambda q: c(q) < (-.0125 if not k else -.0032))
                bad = (c(v) > .0030) | ((np.abs(p(v)) > .0012) if k else False); t = t[~bad[t].any(1)]; use = np.unique(t); inv = np.full(len(v), -1); inv[use] = np.arange(len(use)); v, t = v[use], inv[t]; n = grad(c, v); young = None
                if g == 'scarf': v, t, kk = order(v, t, v[:, 1] > 1.10); n = grad(c, v); y = follow(v[:kk], c, GY[g]['cloth']); yn = grad(GY[g]['cloth'], y); young = (kk, y, yn, .42 + .58 * occlusion(GY[g]['cloth'], y, yn))
                D[k or 'main'] = pack(v, t, n, .42 + .58 * occlusion(c, v, n), weights(f, v, g not in BOTS), build(v, c, GB[g]['cloth'], GS[g]['cloth']), young); tris[f'{g} {k} {sex}'] = len(t)
            q = f'{OUT}{sex}-{g}.json'; json.dump(D, open(q, 'w'), separators=(',', ':')); print(sex, g, {k: v for k, v in tris.items() if k.startswith(g) and k.endswith(sex)}, os.path.getsize(q) // 1024, 'KB', round(time.time() - T0), 's', flush=True)
    if not only or 'core' in only:
        D = dict(rest={k: r6(x) for k, x in dict(P0=P0, C=C, H=H, K=K, A=A).items()}, head=dict(c=HC.tolist(), s=HS), shoe={})
        g = lambda q: field(HA.HAND, np.ascontiguousarray(q, float), False); v, t = mesh(g, (-.06, -.04, -.03), (.05, .14, .05), .0018, 5200); n = grad(g, v, .0003); ao = occlusion(g, v, n, (.003, .006, .012)); D['hand'] = pack(v, t, n, .5 + .5 * ao, HA.weights(v)); D['hand'].update(fx=HA.FX, fy=HA.FY, fl=HA.FL, tb=HA.TB.tolist(), td=HA.TD.tolist(), tl=[HA.T1, HA.T2])
        for k, g in SH.PARTS.items(): v, t = mesh(g, (-.06, -.078, -.075), (.06, .022, .15), .0019, dict(upper=2600, collar=900, toe=800, stripe=1000)[k]); D['shoe'][k] = pack(v, t, grad(g, v), np.ones(len(v)))
        for k, prof in SH.LOFT.items(): v, t, n = SH.loft(prof); D['shoe'][k] = pack(v, t, n, np.ones(len(v)))
        json.dump(D, open(OUT + 'core.json', 'w'), separators=(',', ':')); print('core', os.path.getsize(OUT + 'core.json') // 1024, 'KB', round(time.time() - T0), 's')
if __name__ == '__main__': main(sys.argv[1:])
