# A coach anyone can be: one skeleton, two bodies, two ages of face, a build from lean to strong, and clothes that fit each of them.
# Joints are the same for everybody, so every exercise works for every figure.
import numpy as np
from scipy.interpolate import PchipInterpolator
from sdf import *
nrm = lambda v: np.asarray(v, float) / np.linalg.norm(v)
P0 = np.array([0, .703, 0.]); C = np.array([0, 1.043, 0.])
du = nrm([.766, -.643, -.03]); df = nrm([.72, -.66, .20]); SHX = dict(f=.152, m=.166)
H = np.array([.082, .673, 0.]); dt = nrm([.070, -1, .012]); K = H + dt * .31; ds = nrm([.018, -1, -.035]); A = K + ds * .30
Ru, Rf, Rt, Rs = rot_to(du), rot_to(df), rot_to(-dt), rot_to(-ds)
at = lambda o, R, L, x=0, y=0, z=0: o + R.T @ np.array([x, y, z])
HC = np.array([0, 1.232, .008]); HS = 1.055
lerp = lambda y, ys, xs: PchipInterpolator(ys[::-1], xs[::-1])(np.clip(y, ys[-1], ys[0]))
F = lambda p, v: field(p, np.ascontiguousarray(v, dtype=float), True)
smin = lambda a, b, k: np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / k * .25
mixl = lambda a, b, t: a + (b - a) * t

class Fig:
    """sex: 'f' or 'm'; b: build, -1 lean, 0 athletic, 1 strong; old: 0 young, 1 senior"""
    def __init__(s, sex='f', b=0., old=0.): s.m, s.b, s.old = sex == 'm', b, old; s.sex = sex; s.S = np.array([SHX[sex], 1.039, -.004]); s.E = s.S + du * .245; s.W = s.E + df * .225
    def r(s, *v, g=.13):  # muscles grow with the build
        k = 1 + g * s.b; return tuple(x * k for x in v)
    def torso(s, cloth=False, shirt=False):
        q, m, r = Shape(), s.m, s.r
        if m:
            q.ell((0, .925, -.006), r(.114, .150, .078, g=.05)).ell((0, 1.004, -.012), r(.146, .064, .061, g=.06), .05).ell((0, .805, .000), r(.090, .110, .061, g=.04), .045).ell((0, .702, -.004), (.100, .080, .068), .05)
            q.ell((0, .742, .020), (.068, .064, .049), .035).ell((.078, .735, -.008), (.034, .058, .047), .04)
            q.cone((.112, .985, -.032), (.066, .800, -.024), .0430 * (1 + .16 * s.b), .021, .035)
        else:
            q.ell((0, .925, -.006), r(.102, .150, .073, g=.05)).ell((0, 1.002, -.012), r(.126, .062, .057, g=.06), .05).ell((0, .805, .000), r(.080, .110, .056, g=.04), .045).ell((0, .702, -.004), (.106, .080, .071), .05)
            q.ell((0, .742, .020), (.070, .064, .049), .035).ell((.086, .732, -.010), (.036, .062, .049), .04)
            q.cone((.092, .975, -.034), (.062, .800, -.024), .0340 * (1 + .16 * s.b), .020, .035)
        q.ell((.074 if m else .070, .985, -.050), r(.050, .052, .027), .025, euler(z=-20)).cone((.020, .72, -.044), (.026, .96, -.056), .020, .018, .03)
        q.ell((.071 if m else .066, .795, .022), r(.022, .074, .030, g=.06), .025, euler(z=-9))
        if m:  # chest muscles: two broad plates with a clear lower edge
            if cloth: q.ell((0, .972, .036), r(.110, .056, .038, g=.09), .035).ell((.098, 1.002, .026), r(.037, .035, .025, g=.14), .024).ell((.057, .976, .0395), r(.0590, .0460, .0315, g=.14), .030, euler(z=9, x=-6))
            else: q.ell((.057, .976, .0405), r(.0590, .0460, .0315, g=.14), .014, euler(z=9, x=-6)).ell((.098, 1.002, .026), r(.036, .034, .024, g=.14), .018)
        elif cloth: q.ell((0, .960, .040), (.088, .050, .036), .035).ell((.044, .956, .046), (.044, .040, .030), .030)
        else: q.ell((.046, .958, .046), (.046, .042, .031), .022, euler(z=14))
        if not shirt and (not cloth or not m):
            z = (.0585 if m else .0540) + .0026 * s.b
            for y, w, h in ((.878, .0235, .0205), (.835, .0245, .0200), (.791, .0238, .0205)) if m else ((.876, .0205, .0195), (.834, .0215, .0190), (.791, .0215, .0195)): q.ell((w, y, z), (.0222 if m else .0200, h, .0125), .0065 if m else .0075)
            q.ell((.0225 if m else .0205, .740, z + .0055), (.0195 if m else .0185, .034, .011), .008)
        t = 1.24 if m else 1.; sx = s.S[0]
        q.cone((0, 1.128, -.020), (sx - .030, 1.054, -.018), .029 * t * (1 + .14 * s.b), .024 * t * (1 + .14 * s.b), .03).cone((.022, 1.053, .038), (sx - .026, 1.064, .008), .0066, .0066, .016)
        return q
    def neck(s, q):
        t = (1.17 if s.m else 1.) * (1 + .05 * s.b); return q.cone((0, 1.050, -.014), (0, 1.160, .000), .0425 * t, .0405 * t, .03).cone((.034 * t, 1.140, -.012), (.011, 1.058, .031 * t), .0095, .0065, .012)
    def glutes(s, q, cloth=False):
        q.ell((.054, .668, -.043), (.061, .072, .054) if s.m else (.066, .077, .058), .024, euler(x=8)); return q.ell((0, .682, -.058), (.040, .050, .026), .03) if cloth else q
    def arm(s, q, k0=.03):  # muscles get thicker with the build, never longer
        S, E, W = s.S, s.E, s.W; t = (1.17 if s.m else 1.) * (1 + .13 * s.b); r = lambda x, l, z: (x * t, l, z * t); c = lambda x: x * (1.10 if s.m else 1.); u = (1.12 if s.m else 1.) * (1 + .10 * s.b); f = lambda x, l, z: (x * u, l, z * u)
        q.cone(S, E, c(.029), c(.0225), k0)
        q.ell(at(S, Ru, 0, -.010, .036, 0), r(.041, .072, .041), .016, Ru).ell(at(S, Ru, 0, -.006, .034, .0255), r(.028, .062, .022), .007, Ru).ell(at(S, Ru, 0, -.006, .032, -.0255), r(.028, .060, .022), .007, Ru)
        q.ell(at(S, Ru, 0, .002, .148, .0160), r(.0275, .064, .0270), .006, Ru)
        q.ell(at(S, Ru, 0, .009, .112, -.0165), r(.0270, .078, .0245), .007, Ru).ell(at(S, Ru, 0, -.0150, .122, -.0125), r(.0205, .058, .0215), .006, Ru)
        q.ell(E, (c(.0240), .026, c(.0230)), .018).cone(E, W, c(.0230), c(.0160), .014)
        return q.ell(at(E, Rf, 0, -.0100, .046, .007), f(.0215, .064, .0225), .009, Rf).ell(at(E, Rf, 0, .0105, .058, .001), f(.0200, .064, .0220), .008, Rf).ell(at(W, Rf, 0, 0, -.004, 0), (c(.0140), .026, c(.0188)), .016, Rf)
    def leg(s, q, k0=.04):
        r = lambda *v: s.r(*v, g=.10); q.cone(H, K, .063 if not s.m else .061, .0375, k0)
        q.ell(at(H, Rt, 0, .004, -.128, .030), r(.044, .126, .042), .014, Rt).ell(at(H, Rt, 0, .036, -.148, .010), r(.035, .120, .046), .011, Rt).ell(at(H, Rt, 0, -.022, -.234, .021), r(.0265, .054, .0265), .012, Rt).ell(at(H, Rt, 0, -.026, -.075, .002), (.043, .098, .048), .025, Rt)
        q.ell(at(H, Rt, 0, .014, -.150, -.031), r(.032, .118, .036), .014, Rt).ell(at(H, Rt, 0, -.016, -.150, -.029), r(.029, .118, .035), .014, Rt)
        q.ell(at(K, Rs, 0, 0, 0, .001), (.0340, .074, .0330), .045, Rs).ell(at(K, Rs, 0, 0, .004, .0235), (.0195, .030, .0120), .024, Rs).cone(K, A, .0335, .0205, .025)
        q.ell(at(K, Rs, 0, -.020, -.088, -.016), r(.0275, .074, .0300), .011, Rs).ell(at(K, Rs, 0, .022, -.080, -.014), r(.0270, .068, .0290), .010, Rs).ell(at(K, Rs, 0, .010, -.110, .011), (.0215, .092, .0175), .012, Rs).cone(at(A, Rs, 0, 0, .095, -.014), at(A, Rs, 0, 0, .0, -.017), .012, .0095, .018); return q
    # ---- head: y = 0 at the eyes, z towards the face ----
    def head(s):
        o, q = s.old, Shape(); L = lambda a, b: a + (b - a) * o
        if s.m:
            q.ell((0, .030, -.014), (.0800, .0835, .0920), .03).ell((0, -.034, .010), (.0655, .0715, .0675), .05)
            q.cone((.0590, -.040, -.010), (.0235, -.0960, .0370), .0205, .0195, .032).ell((0, -.0995, .0470), (.0290, .0175, .0230), .026)
            q.ell((.0410, -.0300, .0470), (.0270, .0215, .0235), .024).ell((0, -.0620, .0550), (.0390, .0255, .0275), .028).ell((.0270, .0245, .0610), (.0320, .0115, .0185), .030, euler(y=24))
            q.ell((.0305, .0028, .0760), (.0198, .0142, .0150), .010, op=-1)
            q.cone((0, .0070, .0715), (0, -.0265, .0865), .0072, .0098, .018).ell((0, -.0318, .0900), (.0132, .0106, .0116), .009).ell((.0118, -.0345, .0812), (.0078, .0066, .0090), .007)
            if o: q.ell((.0480, -.0720, .0240), (.0190 * o, .0190 * o, .0190 * o), .030)                       # softer jaw
        else:
            q.ell((0, .030, -.014), (.0790, .0830, .0910), .03).ell((0, L(-.030, -.032), .011), (L(.0625, .0640), L(.0665, .0690), .0670), .05)
            q.cone((.0530, -.036, -.010), (.0170, L(-.0870, -.0905), .040), L(.0180, .0195), L(.0165, .0180), .035).ell((0, L(-.0900, -.0930), .0500), (L(.0205, .0230), L(.0155, .0165), .0215), .028)
            q.ell((.0400, -.0290, L(.0480, .0490)), (L(.0275, .0290), L(.0230, .0235), .0245), .024).ell((0, -.0610, .0565), (.0380, .0245, .0275), .028).ell((.0260, .0260, L(.0570, .0590)), (.0310, .0102, .0175), .030, euler(y=24))
            q.ell((.0305, .0028, .0750), (.0198, .0142, .0150), .010, op=-1)
            n = L(.86, 1); q.cone((0, .0060, .0700), (0, L(-.0240, -.0260), .0840), .0066 * n, .0088 * n, .018).ell((0, L(-.0290, -.0310), .0880), (.0118 * n, .0098 * n, .0108 * n), .009).ell((.0104 * n, L(-.0312, -.0335), .0800), (.0070 * n, .0060 * n, .0085 * n), .007)
        if o > .02: q.cone((.0215, -.0390, .0835 if not s.m else .0850), (.0370, -.0570, .0735 if not s.m else .0745), .0016, .0010, .014 * o, op=-1)      # smile lines
        e = L(1, 1.07) * (1.06 if s.m else 1)
        return q.ell((.0835, -.0020, -.0120), (.0095, .0265 * e, .0185 * e), .010, euler(y=22, z=-8)).ell((.0925, .0010, -.0080), (.0065, .0155 * e, .0100 * e), .007, euler(y=22, z=-8), op=-1).ell((.0835, -.0270 * e, -.0070), (.0065, .0080, .0075), .007)
    along = lambda s, v: (ab(v) - s.S) @ du          # along the upper arm
    fore = lambda s, v: (ab(v) - s.E) @ df           # along the forearm
    # ---- fields ----
    def ready(s):
        s.fB = s.leg(s.arm(s.glutes(s.neck(s.torso())))).P; s.fH = s.head().P; s.fA = s.arm(Shape()).P; s.fL = s.leg(Shape()).P
        s.fT = s.neck(s.torso()).add(s.glutes(Shape())).P; s.gT = s.torso(True).P; s.gS = s.torso(True, True).P; s.gTA = s.arm(s.torso(True, True)).P; s.gN = s.arm(s.neck(s.torso(True, True))).P; s.gL = s.leg(s.glutes(s.torso(True), True)).P
        s.body = lambda v: smin(F(s.fB, v), F(s.fH, (v - HC) / HS) * HS, .016); return s

WAIST, CUFF = .792, .106
BOX = dict(crop=((-.21, .80, -.15), (.21, 1.17, .15)), tank=((-.21, .70, -.16), (.21, 1.17, .16)), tee=((-.33, .70, -.16), (.33, 1.17, .16)), long=((-.55, .69, -.16), (.55, 1.15, .16)), tights=((-.25, .09, -.16), (.25, .82, .16)), shorts=((-.27, .40, -.17), (.27, .82, .17)), joggers=((-.27, .08, -.17), (.27, .82, .17)), scarf=((-.20, .98, -.17), (.20, 1.42, .17)))
class Edge:
    """Signed distance along the cloth to the border of a region (negative inside), so every trim keeps one width. Measured when first needed."""
    def __init__(s, raw, cloth, lo, hi, h=.0015): s.raw, s.cloth, s.lo, s.hi, s.h, s.tree = raw, cloth, lo, hi, h, None
    def __call__(s, v):
        if s.tree is None:
            from scipy.spatial import cKDTree
            p, t = mesh(s.cloth, s.lo, s.hi, s.h); r = s.raw(p); e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); a, b = e[:, 0], e[:, 1]; c = (r[a] < 0) != (r[b] < 0); a, b = a[c], b[c]; k = (r[a] / (r[a] - r[b]))[:, None]; q = p[a] + (p[b] - p[a]) * k
            inside = ((q > np.array(s.lo) + .004) & (q < np.array(s.hi) - .004)).all(1); s.tree = cKDTree(q[inside])
        out = np.where(s.raw(v) < 0, -.06, .06); c = s.cloth(v); near = np.abs(c) < .022; p = v[near]  # judged at the nearest point of the cloth, so the edge is cut straight through it
        for _ in range(2): p = p - grad(s.cloth, p) * s.cloth(p)[:, None]
        d, _ = s.tree.query(p, distance_upper_bound=.06); d = np.minimum(d, .06); out[near] = np.where(s.raw(p) < 0, -d, d); return out
ab = lambda v: v * [0, 1, 1] + np.abs(v) * [1, 0, 0]
def leg_ln(v): return -((ab(v) - H) @ Rt[1])  # down the thigh
def shin(v): return -((ab(v) - K) @ Rs[1])

# ---- tops ---- (negative = covered)
def strap_top(hem, m):  # crop and tank: neckline, straps and armholes
    def g(v):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
        if m: f = lerp(y, [1.075, 1.050, 1.010, .985, .955, .930, .905], [.100, .102, .108, .117, .134, .164, .4]); b = lerp(y, [1.075, 1.050, 1.015, .980, .950, .925, .895, .880], [.098, .094, .082, .078, .088, .114, .166, .4])
        else: f = lerp(y, [1.075, 1.050, 1.010, .985, .955, .930, .905], [.090, .091, .094, .101, .116, .150, .4]); b = lerp(y, [1.075, 1.050, 1.015, .980, .950, .925, .895, .880], [.088, .082, .060, .050, .058, .082, .130, .4])
        t = smooth(-.028, .022, z); side = x - (b * (1 - t) + f * t); w = 1.10 if m else 1; k = smooth(-.034, .010, z)
        n = (1 - np.sqrt((x / ((.056 + .004 * k) * w)) ** 2 + (np.maximum(0, 1.091 - y) / (.058 + ((.080 if m else .092) - .058) * k)) ** 2)) * .055
        return np.maximum(np.maximum(hem - y, side), np.maximum(n, y - 1.168))
    return lambda v: np.where(np.abs(v[:, 0]) > .21, 1., g(v))
def tee_top(fig, hem, sleeve, m, high=False):
    along, fore = fig.along, fig.fore
    def g(v):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; w = 1.12 if m else 1; k = smooth(-.034, .010, z)
        n = y - 1.118 if high else (1 - np.sqrt((x / ((.057 + .003 * k) * w)) ** 2 + (np.maximum(0, 1.104 - y) / (.034 + .020 * k)) ** 2)) * .05
        arm = np.where(x > .165, (along(v) if sleeve < .245 else np.where(fore(v) > -.02, fore(v) + .245, along(v))) - sleeve, -1.)
        return np.maximum(np.maximum(np.where(x < .20, hem - y, -1.), np.maximum(n, y - (1.118 if high else 1.168))), arm)
    return g
def bottom(end, on='thigh'):
    def g(v): return np.where(np.abs(v[:, 0]) > .21, .05, np.maximum(v[:, 1] - WAIST, (leg_ln(v) if on == 'thigh' else shin(v)) - end))
    return g
def stripe(v, half=(.0125, .0085, .0075)): x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; zc = lerp(y, [.74, .673, K[1], A[1]], [-.006, -.004, K[2] - .002, A[2] - .004]); xc = lerp(y, [.74, .673, K[1], A[1]], [.06, H[0], K[0], A[0]]); w = lerp(y, [.74, K[1], A[1]], list(half)); return np.maximum(np.abs(z - zc) - w, xc - x)

def clothes(f):
    """name -> dict(area, cloth, parts): area is where the garment covers the skin, cloth its surface, parts the meshes."""
    m = f.m; T, TA, L = (lambda v: F(f.gT, v)), (lambda v: F(f.gTA, v)), (lambda v: F(f.gL, v)); G = {}
    loose = lambda y, a, b, lo, hi: lo + (hi - lo) * smooth(a, b, y)
    def garment(name, area, cloth, trim=None, extra=None, w=.0036, lift=.0016):
        if trim is None: area = Edge(area, cloth, *BOX[name])
        P = {'': lambda v: np.maximum(cloth(v), area(v) + (.0012 if trim is None else 0))}  # the trim covers the edge
        if trim is None: P['trim'] = lambda v: np.maximum(cloth(v) - lift, np.abs(area(v)) - w)
        elif trim: P['trim'] = trim
        P.update(extra or {})
        if trim is False: P[''] = lambda v: np.maximum(np.maximum(cloth(v), area(v)), v[:, 1] - WAIST + .016)  # the waistband covers the rest
        G[name] = dict(area=area, cloth=cloth, parts=P)
    HIP = .722
    if not m: garment('crop', strap_top(.836, False), lambda v: T(v) - .0036)
    tk = strap_top(HIP, m); garment('tank', tk, lambda v: smin(F(f.gS, v), L(v), .02) - loose(-v[:, 1], -.92, -.74, .0040, .0090))
    sl = .118 if m else .104; te = tee_top(f, HIP, sl, m); along = f.along; slv = lambda v: smooth(.02, sl, along(v))
    garment('tee', te, lambda v: smin(TA(v), L(v), .02) - np.maximum(loose(-v[:, 1], -.94, -.74, .0050, .0095), .0050 + .0065 * slv(v)), w=.0048, lift=.0016)
    lo = tee_top(f, HIP, .245 + .205, m, True); garment('long', lo, lambda v: smin(F(f.gN, v), L(v), .02) - np.maximum(loose(-v[:, 1], -.94, -.74, .0040, .0085), .0036 + .0014 * smooth(.02, .1, along(v))), w=.0046, lift=.0016)
    band = lambda cloth, up=.0016: (lambda v: np.maximum(cloth(v) - up, np.maximum(v[:, 1] - WAIST - .001, WAIST - .028 - v[:, 1])))
    side = lambda cloth, area, up=.0011, half=(.0125, .0085, .0075): (lambda v: np.maximum(np.maximum(cloth(v) - up, stripe(v, half)), np.maximum(v[:, 1] - WAIST + .028, area(v) + .0015)))
    tg = lambda v: np.where(np.abs(v[:, 0]) > .21, .05, np.maximum(v[:, 1] - WAIST, CUFF - v[:, 1])); tc = lambda v: L(v) - .0030; garment('tights', tg, tc, False, {'band': band(tc), 'stripe': side(tc, tg)})
    se = .172 if m else .120; sg = bottom(se); fl = lambda v: .0046 + (.0165 if m else .0120) * smooth(.01, se, leg_ln(v)); sc = lambda v: L(v) - fl(v); garment('shorts', sg, sc, False, {'band': band(sc), 'stripe': side(sc, sg, half=(.0125, .0110, .0110))})
    jg = bottom(.262, 'shin'); jl = lambda v: .0046 + .0085 * smooth(.0, .10, leg_ln(v)) * (1 - .80 * smooth(.17, .255, shin(v))); jc = lambda v: L(v) - jl(v); garment('joggers', jg, jc, False, {'band': band(jc), 'stripe': side(jc, jg), 'cuff': lambda v: np.maximum(jc(v) - .0018, np.maximum(.240 - shin(v), shin(v) - .264))})
    return G
def g_wrap(f): return lambda v: np.maximum(-.030 - (f.fore(v) - .225), (f.fore(v) - .225) - .012)
# headscarf for sport: smooth over head and neck, open around the face
def scarf(f):
    q = Shape().ell((0, .030, -.016), (.0850, .0900, .0985), .03).ell((0, -.030, -.004), (.0770, .0800, .0730), .05).ell((0, -.0880, .0220), (.0520, .0300, .0420), .035).P; n = f.neck(f.torso(True, True)).P
    cloth = lambda v: smin(smin(F(q, (v - HC) / HS) * HS, f.body(v) - .0048, .014), F(n, v) - .0066, .030)
    def g(v):  # an egg-shaped opening for the face, and a hem that dips in front
        p = (v - HC) / HS; x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; c = -.0140; ry = np.where(y > c, .0790, .0815); rx = np.where(y > c, .0625, .0625 - .30 * np.maximum(0, c - y) ** 1.25)
        face = np.where(z > .0, (1 - np.sqrt((x / rx) ** 2 + ((y - c) / ry) ** 2)) * .060, -.05); return np.maximum(face, 1.046 + .55 * np.maximum(0, x * HS - .025) - .25 * np.clip(v[:, 2], -.05, .08) - v[:, 1])
    a = Edge(lambda v: np.where(np.abs(v[:, 0]) > .19, 1., g(v)), cloth, *BOX['scarf']); return dict(area=a, cloth=cloth, parts={'': lambda v: np.maximum(cloth(v), a(v) + .0010), 'trim': lambda v: np.maximum(cloth(v) - .0014, np.abs(a(v)) - .0036)})
