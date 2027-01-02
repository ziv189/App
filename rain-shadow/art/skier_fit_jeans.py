# The jeans as they hang on the owner's sheet: two huge straight tubes of heavy denim that stand on the floor in deep folds. Every
# point of their net (skier_cut.py) is given a place: first on a smooth tube as wide and as deep as the sheet has it at each
# height, then in or out as the traced folds say (skier_fit_trace.py), until front, side and back have the outlines of the sheet.
import numpy as np
from scipy.interpolate import PchipInterpolator as curve
from scipy.ndimage import gaussian_filter1d
import skier_cut as cut
from skier_fit_trace import Folds
from skier_hold import rise

SOLE = .034     # meters from the snow up to the sole of the boot: below it are binding and ski
CROTCH = .725   # meters above the sole where the two legs part
TOP = 1.05, .99 # and where the waist is, behind and in front: nobody sees it under the jersey
# Meters above the sole, then from the middle of the body to the outside of a leg, to its inside, to its front and to its back.
LEG = np.array([(.02, .258, .050, -.150, .165), (.045, .274, .030, -.152, .172), (.065, .282, .012, -.155, .177), (.09, .300, .004, -.160, .187), (.11, .307, .001, -.166, .196), (.155, .310, .001, -.174, .206), (.20, .317, .010, -.184, .205), (.225, .318, .006, -.186, .200), (.26, .311, .001, -.180, .190), (.31, .303, .001, -.172, .181), (.36, .304, .001, -.178, .180), (.40, .300, .004, -.186, .179), (.45, .296, .010, -.191, .178),
    (.49, .290, .011, -.194, .174), (.54, .280, .005, -.193, .161), (.58, .269, .001, -.191, .148), (.63, .257, .001, -.189, .140), (.68, .247, .001, -.188, .139), (.72, .239, .001, -.184, .141), (.755, .228, .001, -.179, .144)]).T
HIPS = np.array([(.70, .240, -.186, .146), (.755, .228, -.179, .146), (.80, .204, -.168, .146), (.86, .192, -.152, .146), (.92, .180, -.134, .144), (.99, .168, -.114, .134), (1.05, .160, -.104, .124)]).T       # half the width, front, back
# The hem: turns away from straight ahead, and meters above the sole. In front it lies on the boot like an open arch.
HEM = np.array([(0, .105), (12, .103), (28, .084), (45, .056), (62, .037), (80, .026), (100, .020), (130, .016), (180, .016)], float).T

section = curve(LEG[0], LEG[1:], axis=1); hips = curve(HIPS[0], HIPS[1:], axis=1); arch = curve(HEM[0], HEM[1])

def super_(a, q): return np.sign(a) * np.abs(a) ** (2 / q)

def ring(h, turn, side):
    """The smooth tube: meters above the sole, and turns round the leg, 0 behind, a quarter outside, half in front. Answers the place and the way out."""
    xo, xi, f, k = section(np.clip(h, LEG[0, 0], LEG[0, -1])); a = turn * 2 * np.pi; q = np.interp(h, [.05, .3, .5, .7], [2.25, 2.4, 2.7, 3.2]); s, c = super_(np.sin(a), q), super_(np.cos(a), q)
    half, mid = (xo - xi) / 2, (xo + xi) / 2; deep = np.where(c > 0, k, -f); x, z = mid + half * s, deep * c; n = np.stack([np.sign(s) * np.abs(s) ** (q - 1) / half, 0 * x, np.sign(c) * np.abs(c) ** (q - 1) / deep], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    m = np.array([side, 1, 1]); return np.stack([x, h, z], -1) * m, n * m

class Jeans:
    def __init__(self):
        self.folds = Folds(); n = 2000; self.h = np.linspace(0, CROTCH, n); self.rows = {}; self.more = {s: np.zeros((3, n)) for s in (1, -1)}; self.edge = {s: self.outline(s) for s in (1, -1)}; self.even()

    def outline(self, side):
        """What the sheet says for each height: the outside, the front and the back of a leg, with all folds."""
        import json, os, cv2
        from skier_fit_trace import HERE, MIDDLE, PX, filled
        s = json.load(open(os.path.join(HERE, '../tools/sheet.json')))['outlines']; out = []; rows = ((879 - self.h / PX) * 4).round().astype(int).clip(0, 941 * 4 - 1)
        big = lambda v: filled([np.array(r) * 4 for r in s[v]], (941 * 4, 1672 * 4)); f, d = big('front'), big('side'); front = (190 - f[rows].argmax(1) / 4) * PX if side > 0 else ((f.shape[1] - f[rows][:, ::-1].argmax(1)) / 4 - 190) * PX
        low = section(np.clip(self.h, LEG[0, 0], LEG[0, -1])); soft = lambda a: gaussian_filter1d(a, .07 / CROTCH * len(a), mode='nearest'); out.append(low[0] + np.clip(front - soft(front), -.03, .03))
        zf, zb = (d[rows].argmax(1) / 4 - MIDDLE['side']) * PX, ((d.shape[1] - d[rows][:, ::-1].argmax(1)) / 4 - MIDDLE['side']) * PX; on = self.h > .125; zf = np.where(on, zf, low[2]); out += [zf, zb]
        return [gaussian_filter1d(a, .004 / CROTCH * len(a)) for a in out]

    def even(self):
        """How the rows are spread: where the cloth goes in and out more of it lies between two heights."""
        turn = np.arange(0, 1, .05); p = self.at(self.h[:, None] * np.ones(len(turn)), turn * np.ones((len(self.h), 1)), 1); d = np.linalg.norm(np.diff(p, axis=0), axis=-1).mean(1); s = np.r_[0, np.cumsum(gaussian_filter1d(d, 30))]; self.long = s[-1]; self.share = s / s[-1]

    def at(self, h, turn, side, folds=1.):
        """With the folds."""
        p, n = ring(h, turn, side); f = self.folds; out = n[..., 0] * side; w = lambda v: np.maximum(v, 0) ** 1.6; front, back, outer, inner = w(-n[..., 2]), w(n[..., 2]), w(out), w(-out); d = np.zeros(h.shape)
        d += front * f.ask('front', -p[..., 0], h) + back * f.ask('back', p[..., 0], h); d += outer * (.6 * f.ask('side', p[..., 2], h + (.012 if side < 0 else 0)) + 0 * h)
        d *= rise(np.abs(p[..., 0]), .0, .07); d += inner * .25 * (f.ask('front', -side * .07 * np.ones_like(h), h) + f.ask('back', side * .07 * np.ones_like(h), h)); d = d * folds * rise(h, .0, .06) * (1 - .6 * rise(h, .60, .72)); d = np.where(np.abs(p[..., 0] + n[..., 0] * d) < .002, 0, d)
        d += outer ** 2 * np.interp(h, self.h, self.more[side][0]) + front ** 2 * np.interp(h, self.h, self.more[side][1]) + back ** 2 * np.interp(h, self.h, self.more[side][2])
        p = p + n * d[..., None]; p[..., 1] -= .6 * np.maximum(d, 0) * rise(h, .06, .14); p[..., 0] = side * np.maximum(p[..., 0] * side, .0015); return p

    def fitted(self, rounds=5):
        """Moves front, back and outside in or out until the outline is that of the sheet."""
        turn = np.linspace(0, 1, 160, endpoint=False); grid = self.h[:, None] * np.ones(160), turn * np.ones((len(self.h), 1))
        for _ in range(rounds):
            for s in (1, -1):
                p = self.at(*grid, s); k = (p[..., 1] / CROTCH * (len(self.h) - 1)).round().astype(int).clip(0, len(self.h) - 1).ravel(); far = [np.full(len(self.h), -9.) for _ in range(3)]
                for i, v in enumerate((p[..., 0] * s, -p[..., 2], p[..., 2])): np.maximum.at(far[i], k, v.ravel())
                want = self.edge[s][0], -self.edge[s][1], self.edge[s][2]
                for i in range(3):
                    miss = want[i] - far[i]; miss[far[i] < -8] = 0; self.more[s][i] += .8 * gaussian_filter1d(np.clip(miss, -.03, .03), .008 / CROTCH * len(self.h))
        self.even(); return self

    def all(self, d):
        """Places for all points of a net of the jeans."""
        p = np.zeros((d['n'], 3))
        for k, name in enumerate(d['names']): on = d['piece'] == k; p[d['faces'][on].ravel()] = self.place(name, d['spots'][on].reshape(-1, 2))
        return p

    def place(self, name, spots):
        """Places for points of the piece `name`. `spots`: column and row on it, in squares of the coarse net. Meters from the snow up."""
        side = 1 if name.endswith('R') else -1; i, j = spots[:, 0], spots[:, 1]; half, n = cut.WAIST // 2, cut.WAIST // 2 + cut.STEP
        if name.startswith('leg'):
            c = i if side > 0 else np.where(i <= half, half - i, n + half - i)      # counted from behind over the outside to the front, and through the step
            turn = .25 + (c - half / 2) / n; t = j / cut.LEG; psi = np.abs((turn - .5 + .5) % 1 - .5) * 360; low = arch(np.clip(psi, 0, 180)); h = np.interp(t, self.share[::-1].max() - self.share[::-1], self.h[::-1]); k = (CROTCH - h) / CROTCH; h = CROTCH - k * (CROTCH - low)
            p = self.at(h, turn, side); top = 1 - rise(j, 0, 4); s = np.where(c == 0, 1., np.clip((c - half) / cut.STEP, 0, 1)); inside = (c >= half) | (c == 0)
            # Where the legs part, the step runs from the front between the legs to the back.
            z = np.interp(s, [0, 1], [section(CROTCH)[2], section(CROTCH)[3]]); step = np.stack([0 * z, CROTCH - .012 * np.sin(np.pi * s), z * (1 - .06 * np.sin(np.pi * s))], -1); w = np.where(inside, np.where(j < 1e-6, 1, 0), 0)[:, None]; p = p * (1 - w) + step * w; p[inside, 0] *= np.clip(j[inside] / 3, 0, 1) * .5 + .5
        else:
            c = i if side > 0 else np.where(i <= half, half - i, i); c = i if side > 0 else half - i; turn = .25 + (c - half / 2) / n; top = TOP[1] + (TOP[0] - TOP[1]) * (.5 + .5 * np.cos(np.pi * c / half)); h = top + (CROTCH - top) * j / cut.RISE; w, f, b = hips(np.clip(h, HIPS[0, 0], HIPS[0, -1])); a = np.pi * (c / half); x, z = np.sin(a), np.cos(a); deep = np.where(z > 0, b, -f)
            trunk = np.stack([side * w * super_(x, 2.4), h, deep * super_(z, 2.4)], -1); leg = self.at(np.minimum(h, .76), turn, side); leg[:, 1] = h; ends = (c == 0) | (c == half); leg[ends, 0] = 0; leg[ends, 2] = np.where(c[ends] == 0, section(np.minimum(h[ends], .755))[3], section(np.minimum(h[ends], .755))[2]); k = rise(j, cut.RISE - 3.5, cut.RISE)[:, None]; p = trunk * (1 - k) + leg * k
        return p + [0, SOLE, 0]
