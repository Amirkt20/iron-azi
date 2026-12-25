# A hand that can open and close. Wrist at the origin, fingers along +y, palm towards +z, thumb on the -x side for a left hand.
from sdf import *
FX = [-.0245, -.0082, .0082, .0240]; FL = [(.0265, .0215), (.0300, .0245), (.0285, .0230), (.0225, .0175)]; FY = [.066, .070, .068, .061]   # index .. little finger
TB, TD, T1, T2 = np.array([-.018, .020, .010]), np.array([-.62, .74, .26]) / np.linalg.norm([-.62, .74, .26]), .030, .026
def palm(s):
    s.ell((0, .000, 0), (.0185, .030, .0135), .012).ell((.001, .034, .001), (.0305, .036, .0140), .014).ell((-.017, .030, .008), (.0135, .024, .0120), .010).ell((.021, .030, .006), (.0110, .028, .0105), .010)
    for x, y in zip(FX, FY): s.ell((x, y - .004, -.003), (.0088, .011, .0096), .006)
    return s
def fingers(s):
    for x, y, (a, b) in zip(FX, FY, FL): s.cone((x, y - .004, 0), (x, y + a, 0), .0088, .0080, .005).cone((x, y + a, 0), (x, y + a + b, 0), .0080, .0066, .003)
    s.cone(TB, TB + TD * T1, .0110, .0092, .009).cone(TB + TD * T1, TB + TD * (T1 + T2), .0090, .0072, .003); return s
HAND = fingers(palm(Shape())).P
def weights(v):  # bones: 0 palm, 1..8 fingers (base, tip), 9-10 thumb
    W = np.zeros((len(v), 11)); d = np.stack([np.abs(v[:, 0] - x) for x in FX], 1); near = d.argmin(1); tq = (v - TB); ta = tq @ TD; tr = np.linalg.norm(tq - ta[:, None] * TD, axis=1); th = smooth(-.004, .010, ta) * (1 - smooth(.0125, .0175, tr)) * (v[:, 1] < .075)
    for i in range(4):
        on = near == i; y = v[:, 1] - FY[i]; a, b = FL[i]; k1 = smooth(-.008, .008, y); k2 = smooth(a - .007, a + .007, y); W[on, 0] += (1 - k1)[on]; W[on, 1 + 2 * i] += (k1 * (1 - k2))[on]; W[on, 2 + 2 * i] += (k1 * k2)[on]
    kt = smooth(T1 - .007, T1 + .007, ta); W *= (1 - th)[:, None]; W[:, 9] += th * (1 - kt); W[:, 10] += th * kt
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return o.astype(np.uint8), q.astype(np.uint8)
