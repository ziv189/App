# Where on a piece of cloth does something have to be sewn so that it hangs where the owner's sheet shows it? tools/standing.mjs
# has written down where every point of the clothes is while the character stands like on the sheet. Here it is asked the
# other way round: this spot of the picture, which spot of the cloth is that? So after new patterns or a new way to hang
# nothing has to be moved by hand.
#
# A picture is flat: x to the right as you look at it, y up from the floor, meters. Views: front, back, left and right (the
# side of the wearer you look at). The shapes that were traced from the sheet are in sheet_shapes.json.
import json, os
import numpy as np
import skier_bake as bake

HERE = os.path.dirname(os.path.abspath(__file__))
SHAPES = json.load(open(os.path.join(HERE, 'sheet_shapes.json')))['shapes']
PIXEL, SOLE, MIDDLE = .0022432, 879, dict(front=190, left=467.5, right=467.5, back=749)     # of the sheet: meters, the floor, the middle of the body
FAR, EYE = 10., .9287       # the camera of the sheet: so far away, so high

def seen(view, p):
    """Places on the body as the camera of the sheet sees them: x, y, and how near."""
    x, y, z = np.moveaxis(np.asarray(p, float), -1, 0); a, near = dict(front=(-x, -z), back=(x, z), left=(z, -x), right=(-z, x))[view]; k = FAR / (FAR - near); return np.stack([a * k, EYE + (y - EYE) * k, near], -1)

def traced(shape, part, view):
    """A traced outline or line on the picture, in meters."""
    s = SHAPES[shape]; ox, oy = s['origin_on_sheet']; p = np.array(s['parts'][part]['points'], float); up = str(s.get('y', 'down')).startswith('up'); return p * [1, 1 if up else -1] + [(ox - MIDDLE[view]) * PIXEL, (SOLE - oy) * PIXEL]

def origin(shape, view): ox, oy = SHAPES[shape]['origin_on_sheet']; return np.array([(ox - MIDDLE[view]) * PIXEL, (SOLE - oy) * PIXEL])

class Standing:
    """All clothes as they hang on somebody who stands like on the sheet. `nets`: for each garment its middle net."""
    def __init__(self, work, nets):
        p = np.array(json.load(open(os.path.join(work, 'standing.json')))).reshape(-1, 3); n = 0; self.net, self.p, self.grid, self.tree = {}, {}, {}, {}
        if len(p) != sum(d['n'] for d in nets.values()): raise SystemExit('standing.json is older than the patterns. Run skier.py once, then tools/standing.mjs, then skier.py with `sewn`')
        for k, d in nets.items(): self.net[k], self.p[k], self.grid[k] = d, p[n:n + d['n']], dict(zip(d['names'], bake.grids(d, 2))); n += d['n']

    def rays(self, garment, view, points, only=None):
        """What you see of a garment at these spots of the picture: [(piece, column, row)] in squares of the coarse net, None where there is nothing."""
        from mathutils.bvhtree import BVHTree
        from mathutils import Vector
        key = garment, view; d = self.net[garment]
        if key not in self.tree:
            q = seen(view, self.p[garment]); f = d['faces']; t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); self.tree[key] = BVHTree.FromPolygons(q.tolist(), t.tolist()), q, t
        tree, q, t = self.tree[key]; out = []; m = len(d['faces'])
        for x, y in points:
            z, hit = 5., None
            for _ in range(12):
                at, _, i, _ = tree.ray_cast(Vector((x, y, z)), Vector((0, 0, -1)))
                if at is None: break
                a, b, c = q[t[i], :2]; w = np.linalg.solve(np.array([[*a, 1], [*b, 1], [*c, 1]]).T, [x, y, 1]); k = i % m; s = d['spots'][k][[0, 1, 2] if i < m else [0, 2, 3]]; name = d['names'][d['piece'][k]]
                if only is None or name in only: hit = (name, *(w @ s)); break
                z = at[2] - 1e-4
            out.append(hit)
        return out

    def line(self, garment, view, points, piece, wide=None, bends=4, more=0.):
        """A seam from the picture on a piece of cloth: one soft curve, since it was cut before there were folds. `wide`: the piece
        goes round and begins again after so many columns. `more`: how far it goes on at both ends, as a share of its length."""
        h = [(c, r) for g in self.rays(garment, view, points, {piece}) if g for _, c, r in [g]]
        if len(h) < 4: return None
        h = np.array(h)
        if wide: h[:, 0] = np.unwrap(h[:, 0], period=wide)
        return soft(h, bends, more)

def soft(h, bends=4, more=0., n=40):
    """The softest line along a cloud of points that come in order. Points far off it don't count."""
    k = max(1, len(h) // 24); q = np.stack([np.convolve(np.pad(h[:, i], k, mode='edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid') for i in (0, 1)], 1); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; t = t / max(t[-1], 1e-9); w = np.ones(len(h)); u = np.linspace(-more, 1 + more, n); deg = min(bends, len(h) - 1)
    for _ in range(6): c = [np.polynomial.chebyshev.chebfit(2 * t - 1, h[:, k], min(deg, 7), w=w) for k in (0, 1)]; off = np.hypot(*[np.polynomial.chebyshev.chebval(2 * t - 1, c[k]) - h[:, k] for k in (0, 1)]); w = 1 / (1 + (off / .35) ** 2)
    inside = np.clip(u, 0, 1); p = np.stack([np.polynomial.chebyshev.chebval(2 * inside - 1, c[k]) for k in (0, 1)], 1); e = 1e-2
    for s, at in ((u < 0, 0.), (u > 1, 1.)):        # beyond its ends it goes straight on
        d = np.array([(np.polynomial.chebyshev.chebval(2 * at - 1, c[k]) - np.polynomial.chebyshev.chebval(2 * (at + (e if at == 0 else -e)) - 1, c[k])) / e for k in (0, 1)]); p[s] += d * np.abs(u[s] - at)[:, None]
    return p

class Fit:
    """How a region of cloth lies in the picture, without its folds: a soft map from millimeters on the cloth to millimeters in the picture."""
    def __init__(self, flat, at, near, box, middle, deg=2, room=60):
        """`flat`: places on the cloth in mm. `at`: the same in the picture, meters. `box`: left, right, low, high in the picture, around `middle`, meters."""
        x, y = at[:, 0] - middle[0], at[:, 1] - middle[1]; on = (x > box[0]) & (x < box[1]) & (y > box[2]) & (y < box[3]) & near; self.deg = deg; self.many = int(on.sum())
        if self.many < 12: raise SystemExit(f'nothing of the cloth hangs there: {box}')
        f = flat[on]; self.mid, self.size = f.mean(0), np.abs(f - f.mean(0)).max(0) + 1e-6; self.lo, self.hi = f.min(0) - room, f.max(0) + room; a = self.terms(f); g = np.stack([x[on], y[on]], 1) * 1000; w = np.ones(len(g))
        for _ in range(8): self.c = np.linalg.lstsq(a * w[:, None], g * w[:, None], rcond=None)[0]; off = np.hypot(*(a @ self.c - g).T); w = 1 / (1 + (off / 12) ** 2)
        self.off = float(np.sqrt(np.median(off ** 2)))

    def terms(self, f): x, y = ((f - self.mid) / self.size).T; return np.stack([x ** i * y ** j for i in range(self.deg + 1) for j in range(self.deg + 1 - i)], 1)

    def __call__(self, x, y):
        """Millimeters from `middle` in the picture, to the right and up, and where that can be trusted."""
        f = np.stack([x.ravel(), y.ravel()], 1); on = ((f > self.lo) & (f < self.hi)).all(1); q = np.full((len(f), 2), 1e6); q[on] = self.terms(f[on]) @ self.c; return q[:, 0].reshape(x.shape), q[:, 1].reshape(x.shape), on.reshape(x.shape)
