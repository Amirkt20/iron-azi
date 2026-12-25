# A training shoe. Origin at the ankle joint, floor at y = -.07, toes towards +z, for the left foot.
from sdf import *
def last(s):
    s.ell((.003, -.044, .088), (.0400, .0260, .0480), .02).ell((.001, -.040, .040), (.0375, .0320, .0560), .03).ell((0, -.036, -.018), (.0325, .0350, .0400), .03).cone((0, -.030, -.012), (0, .012, -.012), .0315, .0290, .02)
    return s
L = last(Shape()).P
fl = lambda v: field(L, np.ascontiguousarray(v, float), False)
def outline(v):  # distance to the sole's outline seen from above
    z = np.clip(v[:, 2], -.056, .132); w = np.interp(z, [-.060, -.050, -.020, .020, .060, .090, .112, .126, .134], [.012, .0265, .0335, .0330, .0390, .0430, .0390, .0260, .010]); c = np.interp(z, [-.06, 0, .05, .1, .13], [0, 0, .002, .004, .001]); return np.abs(v[:, 0] - c) - w
def slab(v, a, b, e=0): y = v[:, 1]; lift = np.interp(v[:, 2], [.07, .14], [0, .012]) + np.interp(v[:, 2], [-.065, -.03], [.004, 0]); return np.maximum(np.maximum(outline(v) - e, np.maximum(v[:, 2] - .133 - e, -.057 - e - v[:, 2])), np.maximum(a + lift - y, y - b - lift * .9))
PARTS = {
    'upper': lambda v: np.maximum(np.maximum(fl(v), v[:, 1] - .010), -.0535 - v[:, 1]),
    'collar': lambda v: np.maximum(np.abs(fl(v) - .0004) - .0034, np.abs(v[:, 1] - .0085) - .0045),
    'mid': lambda v: slab(v, -.0650, -.0485, .0036) + .0008,
    'sole': lambda v: slab(v, -.0700, -.0642, .0030),
    'toe': lambda v: np.maximum(np.maximum(fl(v) - .0014, .106 - v[:, 2]), -.0470 - v[:, 1]),
    'stripe': lambda v: np.maximum(fl(v) - .0013, np.maximum(np.minimum(np.abs(v[:, 2] - .030 + (v[:, 1] + .03) * .75), np.abs(v[:, 2] - .012 + (v[:, 1] + .03) * .75)) - .0042, np.maximum(-.047 - v[:, 1], v[:, 1] + .013))),
}

def loft(prof, n=72):
    """A clean band around the sole: prof is a list of (height, how far out). The outline is followed from above."""
    zs = np.linspace(-.057, .133, 400); z = np.stack([zs, zs]); w = np.interp(zs, [-.060, -.050, -.020, .020, .060, .090, .112, .126, .134], [.012, .0265, .0335, .0330, .0390, .0430, .0390, .0260, .010]); c = np.interp(zs, [-.06, 0, .05, .1, .13], [0, 0, .002, .004, .001])
    P = np.concatenate([np.stack([c + w, zs], 1), np.stack([c - w, zs], 1)[::-1]]); 
    for _ in range(60): P = (np.roll(P, 1, 0) + 2 * P + np.roll(P, -1, 0)) / 4
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(P, -1, 0) - P, axis=1))]); t = np.linspace(0, L[-1], n, endpoint=False); Q = np.stack([np.interp(t, L, np.append(P[:, a], P[0, a])) for a in (0, 1)], 1)
    T = np.roll(Q, -1, 0) - np.roll(Q, 1, 0); N = np.stack([T[:, 1], -T[:, 0]], 1); N /= np.linalg.norm(N, axis=1, keepdims=True); N *= np.sign(((Q - Q.mean(0)) * N).sum(1))[:, None]
    v, nn, f = [], [], []
    for i, (y, e) in enumerate(prof):
        lift = np.interp(Q[:, 1], [.07, .14], [0, .012]) + np.interp(Q[:, 1], [-.065, -.03], [.004, 0]); q = Q + N * e; v.append(np.stack([q[:, 0], y + lift, q[:, 1]], 1)); a, b = prof[max(0, i - 1)], prof[min(len(prof) - 1, i + 1)]; dy, de = b[0] - a[0], b[1] - a[1]; l = np.hypot(dy, de); nn.append(np.stack([N[:, 0] * dy / l, np.full(n, -de / l), N[:, 1] * dy / l], 1))
    for i in range(len(prof) - 1):
        a = i * n + np.arange(n); b = i * n + (np.arange(n) + 1) % n; f += [np.stack([a, b, a + n], 1), np.stack([b, b + n, a + n], 1)]
    m = len(prof); 
    for i, up in ((0, -1), (m - 1, 1)): k = len(np.concatenate(v)); v.append(np.array([[Q[:, 0].mean(), v[i][:, 1].mean(), Q[:, 1].mean()]])); nn.append(np.array([[0, up, 0.]])); v.append(v[i].copy()); nn.append(np.tile([0, up, 0.], (n, 1))); a = k + 1 + np.arange(n); f.append(np.stack([np.full(n, k), a, k + 1 + (np.arange(n) + 1) % n], 1))
    v, nn, f = np.concatenate(v), np.concatenate(nn), np.concatenate(f); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); flip = np.einsum('ij,ij->i', g, nn[f].mean(1)) < 0; f[flip] = f[flip][:, ::-1]; return v, f, nn
LOFT = {'mid': [(-.0650, .0015), (-.0640, .0034), (-.0590, .0042), (-.0530, .0036), (-.0490, .0028), (-.0476, .0012), (-.0474, -.004)], 'sole': [(-.0700, -.002), (-.0697, .0014), (-.0685, .0030), (-.0660, .0034), (-.0642, .0030), (-.0640, .000)]}
for k in LOFT: PARTS.pop(k)
