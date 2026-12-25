# A small signed-distance modeller: smooth unions of ellipsoids and round cones, meshed with marching cubes.
import numpy as np, numba as nb
from skimage.measure import marching_cubes
import fast_simplification as fs

ELL, CONE = 0, 1
def rot_to(y, z=(0, 0, 1)):  # rows are local axes: Y along y, Z towards z
    y = np.asarray(y, float); y = y / np.linalg.norm(y); z = np.asarray(z, float); z = z - y * z.dot(y); z /= np.linalg.norm(z); return np.array([np.cross(y, z), y, z])
def euler(x=0, y=0, z=0):
    x, y, z = np.radians([x, y, z]); cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return (np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])).T
class Shape:
    """Primitives in order; each is blended into what came before with its own radius k. op=-1 carves, op=0 intersects."""
    def __init__(s): s.rows = []
    def ell(s, c, r, k=.02, R=None, op=1): s.rows.append([ELL, *c, *(r if np.ndim(r) else (r, r, r)), 0, *(np.eye(3) if R is None else R).ravel(), k, op]); return s
    def cone(s, a, b, ra, rb, k=.02, op=1): s.rows.append([CONE, *a, *b, ra, rb, 0, 0, 0, 0, 0, 0, 0, 0, k, op]); return s
    def add(s, o): s.rows += o.rows; return s
    @property
    def P(s): return np.array(s.rows, float)

@nb.njit(fastmath=True, cache=True)
def one(q, x, y, z):
    if q[0] == 0:
        X, Y, Z = x - q[1], y - q[2], z - q[3]
        a = (q[8] * X + q[9] * Y + q[10] * Z) / q[4]; b = (q[11] * X + q[12] * Y + q[13] * Z) / q[5]; c = (q[14] * X + q[15] * Y + q[16] * Z) / q[6]
        k0 = np.sqrt(a * a + b * b + c * c); k1 = np.sqrt((a / q[4]) ** 2 + (b / q[5]) ** 2 + (c / q[6]) ** 2)
        return k0 * (k0 - 1) / k1 if k1 > 1e-9 else -min(q[4], q[5], q[6])
    bx, by, bz = q[4] - q[1], q[5] - q[2], q[6] - q[3]; l2 = bx * bx + by * by + bz * bz; r1, r2 = q[7], q[8]; rr = r1 - r2; a2 = l2 - rr * rr; il2 = 1 / l2
    px, py, pz = x - q[1], y - q[2], z - q[3]; yy = px * bx + py * by + pz * bz; zz = yy - l2
    vx, vy, vz = px * l2 - bx * yy, py * l2 - by * yy, pz * l2 - bz * yy; x2 = vx * vx + vy * vy + vz * vz; y2 = yy * yy * l2; z2 = zz * zz * l2
    k = np.sign(rr) * rr * rr * x2
    if np.sign(zz) * a2 * z2 > k: return np.sqrt(x2 + z2) * il2 - r2
    if np.sign(yy) * a2 * y2 < k: return np.sqrt(x2 + y2) * il2 - r1
    return (np.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1

@nb.njit(fastmath=True, parallel=True, cache=True)
def field(P, V, sym):
    n = V.shape[0]; out = np.empty(n)
    for i in nb.prange(n):
        x, y, z = V[i, 0], V[i, 1], V[i, 2]
        if sym: x = abs(x)
        d = 1e3
        for j in range(P.shape[0]):
            q = P[j]; e = one(q, x, y, z); k, op = q[17], q[18]
            if op > 0: h = max(k - abs(d - e), 0.) / k; d = min(d, e) - h * h * k * .25
            elif op < 0: h = max(k - abs(-d - e), 0.) / k; d = max(d, -e) + h * h * k * .25
            else: h = max(k - abs(d - e), 0.) / k; d = max(d, e) + h * h * k * .25
        out[i] = d
    return out

def mesh(f, lo, hi, h, faces=None, keep=5.0, cull=None, warp=None):
    """f(points)->distance. Looks closely only at blocks near the surface. Returns vertices, triangles."""
    lo, hi = np.array(lo, float), np.array(hi, float); B = 6; n = np.maximum(1, np.ceil((hi - lo) / (h * B)).astype(int)); N = n * B + 1
    gc = np.stack(np.meshgrid(*[lo[a] + (np.arange(n[a]) + .5) * h * B for a in range(3)], indexing='ij'), -1).reshape(-1, 3); near = np.abs(f(gc)) < h * B * 1.35 + .012
    vol = np.full(N, 1., np.float32); coarse = f(gc).reshape(n); vol[:-1, :-1, :-1] = np.repeat(np.repeat(np.repeat(coarse, B, 0), B, 1), B, 2)
    ids = np.argwhere(near.reshape(n)); o = np.arange(B + 1); off = np.stack(np.meshgrid(o, o, o, indexing='ij'), -1).reshape(-1, 3)
    for s in range(0, len(ids), 4000):
        g = (ids[s:s + 4000, None] * B + off[None]).reshape(-1, 3); vol[g[:, 0], g[:, 1], g[:, 2]] = f(lo + g * h)
    v, t, _, _ = marching_cubes(vol, 0.0, spacing=(h, h, h)); v = v + lo
    # settle the vertices onto the true surface
    for _ in range(2): g = grad(f, v); v = v - g * f(v)[:, None]
    if cull is not None:  # drop walls nobody can see before the triangles are shared out
        bad = cull(v); t = t[~bad[t].all(1)]; use = np.unique(t); inv = np.full(len(v), -1); inv[use] = np.arange(len(use)); v, t = v[use], inv[t]
    if faces and len(t) > faces:
        w = v if warp is None else warp[0](v); w, t = fs.simplify(w.astype(np.float32), t.astype(np.int32), target_count=faces, agg=keep); v = w.astype(float) if warp is None else warp[1](w.astype(float))
        for _ in range(3): v = v - grad(f, v) * np.clip(f(v), -.0030, .0030)[:, None]
    return v, t
def grad(f, v, e=.0006):
    g = np.stack([f(v + np.eye(3)[a] * e) - f(v - np.eye(3)[a] * e) for a in range(3)], -1); return g / np.maximum(1e-9, np.linalg.norm(g, axis=1, keepdims=True))
def occlusion(f, v, n, reach=(.006, .014, .028, .05)):
    a = np.zeros(len(v)); w = 1.
    for r in reach: a += w * np.clip(r - f(v + n * r), 0, None) / r; w *= .62
    return np.clip(1 - a * .62, 0, 1)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
