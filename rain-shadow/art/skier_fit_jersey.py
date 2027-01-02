# The jersey as it hangs on the owner's sheet: a bell, narrow at the neck and wide at the hem, with shoulder seams that have
# slipped down to the upper arm, sleeves as wide as a thigh, and cuffs that bunch up over the gloves. Its net is pulled tight like a
# soap skin over a smooth shape with these measures. Then the traced folds go on (skier_fit_trace.py).
import numpy as np
from scipy.interpolate import PchipInterpolator as curve
import skier_cut as cut, skier_fit as fit
from skier_fit_trace import Folds
from skier_hold import rise

SOLE = .034
# Meters above the sole, half the width, front, back.
TRUNK = np.array([(.70, .236, -.200, .194), (.76, .233, -.199, .194), (.82, .228, -.196, .194), (.88, .216, -.190, .192), (.95, .198, -.182, .188), (1.00, .187, -.176, .186), (1.05, .184, -.172, .184), (1.11, .179, -.166, .180), (1.16, .172, -.161, .176), (1.21, .160, -.155, .171), (1.28, .165, -.148, .166), (1.36, .182, -.136, .158), (1.41, .182, -.125, .152), (1.45, .168, -.113, .146), (1.48, .145, -.102, .138), (1.505, .112, -.090, .122), (1.54, .078, -.068, .088), (1.62, .070, -.060, .074)]).T
# The sleeve from the shoulder to the cuff: height, middle aside and toward the back, half its width seen from the front and from the side.
ARM = np.array([(1.452, .030, .006, .045, .060), (1.458, .088, .008, .060, .066), (1.446, .136, .012, .071, .075), (1.408, .167, .018, .073, .084), (1.36, .188, .022, .070, .088), (1.30, .207, .024, .071, .090), (1.22, .232, .021, .071, .094), (1.145, .250, .015, .073, .097), (1.09, .257, .003, .075, .097), (1.05, .263, -.011, .077, .095), (1.015, .265, -.023, .081, .089), (.985, .266, -.038, .081, .083), (.962, .265, -.050, .077, .075), (.945, .266, -.060, .067, .063), (.925, .264, -.069, .059, .056), (.895, .262, -.081, .057, .055)])
HEM = .775, .024       # height of the hem at the sides and behind, and how much higher it is in the middle of the front
SEAM = (.222, 1.462, .016), (.158, 1.215, .012)   # the armhole: its highest point, and its lowest under the arm

trunk_ = curve(TRUNK[0], TRUNK[1:], axis=1)

def trunk(p, q=2.35):
    w, f, b = trunk_(np.clip(p[:, 1] - SOLE, TRUNK[0, 0], TRUNK[0, -1])); z = p[:, 2]; deep = np.where(z < 0, -f, b); r = ((np.abs(p[:, 0]) / w) ** q + (np.abs(z) / deep) ** q + 1e-9) ** (1 / q); return (r - 1) * np.minimum(w, deep)

class Axis:
    """The line a sleeve runs along, with two thicknesses."""
    def __init__(self, side):
        t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ARM[:, :3], axis=0), axis=1))]; u = np.linspace(0, t[-1], 110); a = curve(t, ARM, axis=0)(u); self.o = np.stack([a[:, 1] * side, a[:, 0] + SOLE, a[:, 2]], 1); self.r = a[:, 3:]; d = np.gradient(self.o, axis=0); self.d = d / np.linalg.norm(d, axis=1, keepdims=True); self.x = np.array([1., 0, 0]) - self.d * self.d[:, :1]; self.x /= np.linalg.norm(self.x, axis=1, keepdims=True); self.z = np.cross(self.x, self.d); self.side = side
        self.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.o, axis=0), axis=1))]

    def near(self, p):
        """Where along the line each point is, in meters, and how far outside of the sleeve."""
        i = ((p[:, None] - self.o[None]) ** 2).sum(-1).argmin(1); v = p - self.o[i]; along = (v * self.d[i]).sum(1); j = np.clip(i + np.sign(along).astype(int), 0, len(self.o) - 1); k = np.clip(np.abs(along) / (np.linalg.norm(self.o[j] - self.o[i], axis=1) + 1e-9), 0, 1)[:, None]; mix = lambda a: a[i] * (1 - k) + a[j] * k; v = p - mix(self.o); r = mix(self.r); x, z = (v * mix(self.x)).sum(1), (v * mix(self.z)).sum(1); rest = np.maximum(0, np.abs((v * mix(self.d)).sum(1)) - 1e-3)
        far = (np.sqrt((x / r[:, 0]) ** 2 + (z / r[:, 1]) ** 2 + 1e-9) - 1) * r.min(1); return self.s[i] + along, np.where((i == 0) & (along < 0), np.hypot(far, rest), far), np.arctan2(z, x * self.side)

class Jersey:
    def __init__(self):
        self.folds = Folds(); self.arm = {s: Axis(1 if s == 'R' else -1) for s in 'LR'}; net = cut.Net(); rows = cut.jacket(net); d = net.done(); self.net = d; self.rows = {k: np.vectorize(d['new'].get)(v) for k, v in rows.items()}; self.lean = self.leaning(); self.all = []

    def leaning(self):
        """Whether a point belongs to the trunk (below 0) or to a sleeve (above 0): near the armhole both count, further away only its own."""
        from scipy.sparse.csgraph import dijkstra
        a, e = fit.near(self.net); ring = np.unique(np.concatenate([self.rows['sleeve' + s][0] for s in 'LR'])); far = dijkstra(a, unweighted=True, indices=ring, min_only=True); own = np.zeros(self.net['n']) - 1
        for s in 'LR': own[self.rows['sleeve' + s][1:]] = 1
        self.which = np.zeros(self.net['n'], int)
        x = self.start(); self.which = np.where(x[:, 0] > 0, 1, 0); return own * far

    def start(self):
        """A rough guess: everything about where it belongs."""
        r_, p, f = self.rows, np.zeros((self.net['n'], 3)), cut.FRONT; low, front, back = r_['low'], r_['front'], r_['back']
        for r in range(low.shape[0]): h = 1.215 + (HEM[0] - 1.215) * r / (low.shape[0] - 1); w, zf, zb = trunk_(h); a = np.arange(2 * f) * np.pi / f; p[low[r]] = np.stack([np.cos(a) * w, 0 * a + h + SOLE, np.where(np.sin(a) > 0, zf, -zb) * np.sin(a)], 1)
        n = front.shape[1] - 1
        for b, sheet, z in ((1, front, -1), (-1, back, 1)):
            for r in range(sheet.shape[0] - 1, -1, -1): k = 1 - r / (sheet.shape[0] - 1); x = np.linspace(1, -1, n + 1) * b * (.19 - .02 * k); p[sheet[r]] = np.stack([x, 1.25 + k * (.25 + .05 * (1 - np.clip(np.abs(x) / .2, 0, 1))), np.full(n + 1, z * .15 * (1 - k) ** .6)], 1)
        for s in 'LR':
            g, a = r_['sleeve' + s], self.arm[s]; m = g.shape[1]; t = np.arange(m) * 2 * np.pi / m
            for r in range(1, g.shape[0]):
                i = int(35 + (109 - 35) * r / (g.shape[0] - 1)); out = -np.cos(t); fore = -np.sin(t) * (1 if s == 'R' else -1); p[g[r]] = a.o[i] + a.x[i] * (out * a.r[i, 0] * a.side)[:, None] + a.z[i] * (fore * a.r[i, 1])[:, None]
        g = r_['collar']; m = g.shape[1]; t = np.arange(m) * 2 * np.pi / m
        for r in range(g.shape[0]): p[g[r]] = np.stack([np.cos(t) * .08, np.full(m, 1.555 - .015 * r), -np.sin(t) * .075], 1)
        return p

    def shape(self, lean, right):
        """How far out of the jersey points are. `lean`: see above."""
        def f(p):
            t = trunk(p); a = np.where(right, self.arm['R'].near(p)[1], self.arm['L'].near(p)[1]); far = .03 * rise(1.40 + SOLE - p[:, 1], 0, .10); return fit.smooth_min(t + np.maximum(0, lean - 1.5) * .03, a + np.maximum(0, -lean - .5) * far, .05)
        return f

    def smooth(self):
        """The three nets without folds."""
        d, r, p = self.net, self.rows, self.start(); lean, right = self.lean, p[:, 0] > 0; c0 = r['collar'][0]; up = (0, 1, 0); rails = [(r['low'][-1], (0, HEM[0] + SOLE, 0), up), (c0, (0, 1.512 + SOLE, 0), (0, 1, -.25))]
        for s, m in (('L', -1), ('R', 1)):
            a = self.arm[s]; rails.append((r['sleeve' + s][-1], a.o[-1], a.d[-1])); top, low = (np.array([x * m, y + SOLE, z]) for x, y, z in SEAM); rails.append((r['sleeve' + s][0], top, np.cross(top - low, [0, 0, 1.])))
        # The points of an armhole stay in its plane but may slide along, except the highest and the lowest.
        p = fit.relax(d, p, self.shape(lean, right), rails, 260); out = [(d, p, lean, right, None)]
        for _ in range(2): d, q, table = fit.finer(d, p, None); lean, right = lean[table].mean(1), right[table].mean(1) > .5; keep = fit.rim(d); on = fit.onto(self.shape(lean, right), q, None, 2); q[~keep] = on[~keep]; p = q; out.append((d, p, lean, right, table))
        return out

    def made(self):
        """The three nets with folds: net, points, table."""
        import skier_bake as bake
        out = []; f = self.folds
        for d, p, lean, right, table in self.smooth():
            n = bake.normals(d, p); h = p[:, 1] - SOLE; sleeve = rise(lean, -1, 1); side = np.where(p[:, 0] > 0, 1, -1); w = lambda v: np.maximum(v, 0) ** 1.5; s_, ang = np.zeros(len(p)), np.zeros(len(p))
            for k, s in enumerate('LR'): on = right == (s == 'R'); q = self.arm[s].near(p[on]); s_[on], ang[on] = q[0], q[2]
            d_ = w(-n[:, 2]) * f.ask('front', -p[:, 0], h) + w(n[:, 2]) * f.ask('back', p[:, 0], h); far = np.abs(p[:, 0]); d_ *= 1 - .9 * (1 - sleeve) * rise(far, .165, .19) * rise(h, .9, .98); d_ += sleeve * w(n[:, 0] * side) * f.ask('side', p[:, 2], h); d_ *= rise(1.47 - h, 0, .08)
            # The long flat folds of heavy knit that hangs from the shoulders, deeper toward the hem, and the rolls over the cuff.
            a = np.arctan2(p[:, 0], -p[:, 2]); fall = (1 - sleeve) * rise(1.35 - h, 0, .5); flat = 1 - .75 * np.exp(-(p[:, 0] / .13) ** 2) * (p[:, 2] < 0) * rise(h, .9, 1.0) - .8 * np.exp(-(p[:, 0] / .17) ** 2) * (p[:, 2] > 0) * rise(h, 1.0, 1.1); d_ += fall * flat * (.010 * np.sin(a * 7 + .8 + .6 * np.sin(h * 5)) + .006 * np.sin(a * 12.3 + 2.1))
            long_ = self.arm['L'].s[-1]; c = long_ - s_; roll = sleeve * np.exp(-((c - .085) / .05) ** 2); d_ += roll * (.009 * np.sin((c - .035) * 2 * np.pi / .052 + 1.1 * np.sin(ang + .5)) + .003); d_ += sleeve * rise(s_, .10, .2) * rise(c, .10, .16) * (.0045 * np.sin(s_ * 62 + 2.2 * np.sin(ang * 1.) + side * .7) * rise(np.cos(ang - 2.2), -.3, .8) + .003 * np.sin(ang * 3 + s_ * 20 + side))
            q = p + n * d_[:, None]
            # The hem is an arch in front and straight behind.
            arch = rise(p[:, 2], .02, -.12) * (1 - rise(far, .03, .215) ** 1.) * HEM[1]; q[:, 1] += arch * rise(1.15 - h, 0, .36) * (1 - sleeve); out.append((d, q, table, lean))
        return out
