# The hood of the white hoodie under the jersey. Nobody wears it up: it lies open around the neck like a thick collar and hangs
# down behind. Heavy fleece with a lining keeps its shape by itself, so nothing has to fall here. The shape is given as cuts
# through the hood, from the neck up its inside, over the rim, and down its outside onto the shoulders.
import numpy as np
from scipy.interpolate import PchipInterpolator as curve
import skier_cut as cut, skier_fit as fit, skier_hold as hold
from skier_parts import step

ROUND, DEEP = 30, 10        # squares from the middle in front round the neck and back to it, and from the neck over the rim to the edge outside

# For each cut: degrees from the back, then pairs: meters from the middle of the neck, and meters over its lower end. Inside up, over the
# rim, and outside down. Measured on the owner's sheet: from behind it ends in a point, in front its edges run down into the V.
CUTS = {
    0: [(.072, -.030), (.086, -.005), (.108, .040), (.130, .080), (.150, .098), (.166, .088), (.178, .050), (.196, -.005), (.195, -.055), (.174, -.097), (.152, -.098)],
    24: [(.072, -.030), (.086, -.005), (.108, .040), (.131, .080), (.153, .097), (.170, .086), (.181, .048), (.196, -.002), (.194, -.042), (.176, -.070), (.155, -.072)],
    50: [(.071, -.032), (.084, -.008), (.106, .034), (.130, .072), (.153, .089), (.171, .078), (.181, .044), (.190, .006), (.188, -.016), (.175, -.028), (.157, -.032)],
    68: [(.070, -.034), (.080, -.012), (.094, .024), (.109, .054), (.125, .067), (.145, .061), (.162, .036), (.176, .008), (.176, -.008), (.166, -.018), (.150, -.024)],
    90: [(.068, -.040), (.072, -.016), (.076, .010), (.081, .032), (.090, .043), (.107, .041), (.127, .026), (.143, .008), (.148, -.005), (.142, -.015), (.128, -.022)],
    112: [(.067, -.046), (.069, -.026), (.072, -.002), (.077, .018), (.086, .028), (.099, .026), (.114, .014), (.126, -.003), (.130, -.014), (.126, -.022), (.114, -.028)],
    135: [(.069, -.054), (.070, -.038), (.073, -.018), (.078, .002), (.086, .010), (.097, .007), (.109, -.005), (.118, -.018), (.120, -.027), (.116, -.034), (.106, -.038)],
    160: [(.084, -.064), (.085, -.054), (.088, -.042), (.092, -.031), (.099, -.025), (.107, -.029), (.115, -.038), (.120, -.047), (.121, -.054), (.117, -.060), (.109, -.063)],
    180: [(.098, -.078), (.099, -.071), (.101, -.064), (.104, -.057), (.107, -.053), (.111, -.055), (.114, -.060), (.116, -.066), (.116, -.071), (.114, -.074), (.110, -.076)],
}
SINK = .0       # the hoodie sits a little lower on the neck in front than the numbers say

def shape(u, v, folds=True):
    """Where the hood is: `u` round the neck from the middle in front over the left and the back to the right, `v` along a cut, both 0 to 1. Meters, from the neck."""
    a = (u * 2 - 1) * max(CUTS); k = np.array(sorted(CUTS)); table = np.array([CUTS[x] for x in k], float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(table, axis=1).mean(0).T))]; d /= d[-1]
    fine = curve(d, table, axis=1)(np.linspace(0, 1, 65)); both = np.concatenate([fine[:0:-1], fine]); at = np.r_[-k[:0:-1], k]; rows = curve(at, both, axis=0)
    c = rows(a.ravel()); w = v.ravel() * 64; i = np.minimum(w.astype(int), 63); t = (w - i)[:, None]; n = np.arange(len(i)); q = c[n, i] * (1 - t) + c[n, i + 1] * t; r, y = q.T; a = np.radians(a.ravel()); v = v.ravel(); side = np.sign(a)
    if folds:       # it is soft: shallow dents round the back, deeper where it turns over the shoulder, and no two alike
        open_ = step(np.abs(np.degrees(a)), 172, 118); out = step(v, .42, .62); r = r + open_ * out * (.003 * np.sin(a * 5.2 + 1.1 + v * 4) + .0025 * np.sin(a * 9.3 - v * 7.5) + .003 * np.sin(v * 15 + 2.2 * np.sin(a * 2.3)) * step(v, .55, .75))
        y = y + open_ * (.003 * np.sin(a * 3.1 + .6) + .002 * np.sin(a * 7.7 + 2.)) * step(v, .1, .4) * step(v, 1.02, .6); r = r + .004 * open_ * np.sin(a * 6.5 + 9 * v) * step(v, .05, .2) * step(v, .45, .25)
    low = SINK * step(np.abs(np.degrees(a)), 95, 150); z = np.cos(a) * r + .006; return np.stack([np.sin(a) * r, y - low, z], 1)

def net_():
    net = cut.Net(); ids = net.points(DEEP + 1, ROUND + 1); net.sheet('hood', ids); d = net.done(); return d, np.vectorize(d['new'].get)(ids)

class Hood:
    """The hood on somebody standing straight, as three nets like those of the jersey."""
    def __init__(self, b):
        self.b = b; d, ids = net_(); u, v = np.zeros(d['n']), np.zeros(d['n']); v[ids], u[ids] = np.meshgrid(np.linspace(0, 1, DEEP + 1), np.linspace(0, 1, ROUND + 1), indexing='ij'); self.all = []; table = None; o = b.at('neck')
        for n in range(3):
            if n: d, table = cut.halve(d); u, v = u[table].mean(1), v[table].mean(1)
            # How freely it moves: not at the neck and the ends in front, most at the rim behind.
            free = step(v, .03, .4) * step(np.abs(u - .5), .46, .24); self.all.append(dict(net=d, p=o + shape(u, v), along=free, pin=((v < 1e-6) | (np.abs(u - .5) > .4999)) * 1., face=0 * v, u=u, v=v, table=table))

    def shares(self):
        """The ends and the inside belong to the jersey and the neck, the rest to a bone of its own."""
        b = self.b; out = []
        for c in self.all: k = .85 * c['along']; w = np.zeros((c['net']['n'], len(b.names))); w[:, b.id['chest']] = (1 - k) * .78; w[:, b.id['neck']] = (1 - k) * .22; w[:, b.id['hoodDown']] = k; out.append(w)
        return out

def over(c, p, jersey, turn, gap=.006, reach=.10):
    """Lays the hood `c` on the jersey, (points, squares): a soft push up and out wherever the jersey would look through. What goes down to
    the neck stays inside of it, where nobody looks. `turn`: how the chest is turned."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(jersey[0].tolist(), [list(map(int, f)) for f in jersey[1]]); a = (c['u'] * 2 - 1) * np.pi; back = step(np.abs(a), 1.9, .7); side = .35 + .55 * back * step(c['v'], .5, .8); way = np.stack([np.sin(a) * side, np.sqrt(1 - side ** 2), np.cos(a) * side], 1) @ turn.T; lift = np.zeros(len(p))
    for i, (q, w) in enumerate(zip(p, way)):
        if c['v'][i] < .4: continue
        at = tree.ray_cast(Vector(q + reach * w), Vector(-w), reach + gap)[3]; lift[i] = 0 if at is None else reach + gap - at
    near, _ = fit.near(c['net']); near = fit.diags(1 / np.asarray(near.sum(1)).ravel()) @ near; top = lift
    for _ in range(10 if len(p) > 2000 else 5): top = np.maximum(lift, near @ top * .97)
    for _ in range(12 if len(p) > 2000 else 5): top = .4 * top + .6 * (near @ top)
    return p + way * (top * step(c['v'], .30, .52))[:, None]
