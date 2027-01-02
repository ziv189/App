# How a spruce grows at the tree line, as plain numbers: a straight trunk, a ring of branches for every year that hang and
# turn up at their ends, bent cards of needles on them (spruce_twigs.py), and old snow in cushions on top.
#
# Everything is in meters, z up, the foot of the trunk at zero. The sun stands still and the trees are never turned, so how
# much light gets to every corner past the rest of the tree is worked out here as well, and the game only looks it up.

import math
import numpy as np

SHEET, CW, CH, BARK, LONG = 2048, 896, 512, 256, 1.6
REACH = 1.53                                  # meters of a cell that hold a branch
STEM = .70                                    # where the stem runs in the cells of hanging twigs, from -1 below to 1 above
AZ, EL = 254, 1.9                             # where the sun stands (src/view/real/light.js)
NEEDLES, WOOD, SNOW = 0., .5, 1.              # what a corner belongs to, in the last byte of its color. Snow is .8 to 1: how much
STORM = math.radians(195)                     # the side the snow came from, counted in Blender from +x over +y
NEAR_EYES = 4.6                               # meters. Below that you ski past it, above it you only look up at it


def toward(az, el):
    a, e = math.radians(az), math.radians(el)
    return np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)])


SUN = toward(AZ, EL)

# tall: meters. wide: longest branch. foot: where the lowest living branches are. shape: how quickly it gets wider from the
# top down, 1 is a cone and less is a column. ring: meters between the rings. each: branches in a ring. load: how much snow.
# sag: how much the branches hang. gaps: the share of them that has died. bare: dead ones below the crown.
KINDS = {
    'spire': dict(seed=3, tall=13.5, wide=1.98, foot=.16, shape=.73, ring=.355, each=5.1, load=.38, sag=1.00, gaps=.04, thick=.125),
    'old':   dict(seed=17, tall=16.5, wide=2.50, foot=.95, shape=.66, ring=.43, each=4.9, load=.28, sag=1.35, gaps=.12, thick=.17, bare=12),
    'heavy': dict(seed=23, tall=10.0, wide=1.68, foot=.10, shape=.70, ring=.325, each=4.4, load=.80, sag=1.45, gaps=.02, thick=.11),
    'windy': dict(seed=41, tall=11.5, wide=2.05, foot=.18, shape=.72, ring=.36, each=5.0, load=.34, sag=.90, gaps=.08, thick=.13, flag=.40, bare=4, twin=True),
    'dead':  dict(seed=59, tall=9.5, wide=1.25, foot=.7, shape=.45, ring=.40, each=3.4, load=.5, sag=.7, gaps=.30, thick=.115, dead=True),
}
ORDER = list(KINDS)


def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def mix(a, b, k): return a + (b - a) * k
def smooth(a, b, x): k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)


class Outline:
    """How far the needles of each cell reach to both sides of its axis, so the cards don't carry empty air around."""
    def __init__(s, cover):
        s.cells = {}
        for row in range(4):
            for col in range(2):
                a = cover[row * CH:(row + 1) * CH, col * CW:(col + 1) * CW] > .12
                half = CH / 2; up, low = np.zeros(CW), np.zeros(CW)
                for x in range(CW):
                    y = np.flatnonzero(a[:, x])
                    if len(y): up[x], low[x] = (half - y[0]) / half, (half - y[-1]) / half
                s.cells[row, col] = up, low
        import cv2
        s.snow = cv2.resize(cover[2 * CH:3 * CH, :CW].astype(np.float32), (CW // 16, CH // 16), interpolation=cv2.INTER_AREA)

    def thick(s, u, v):
        """How thick the snow lies on a spray at these places, 0 to 1."""
        x = np.clip(np.asarray(u) * REACH / LONG * s.snow.shape[1] - .5, 0, s.snow.shape[1] - 1.001); y = np.clip((.5 - np.asarray(v) / 2) * s.snow.shape[0] - .5, 0, s.snow.shape[0] - 1.001)
        i, j = y.astype(int), x.astype(int); a, b = y - i, x - j; t = s.snow
        return (t[i, j] * (1 - b) + t[i, j + 1] * b) * (1 - a) + (t[i + 1, j] * (1 - b) + t[i + 1, j + 1] * b) * a

    def between(s, cell, u0, u1):
        up, low = s.cells[cell]
        a, b = int(np.clip(u0 * REACH / LONG * CW, 0, CW - 1)), int(np.clip(u1 * REACH / LONG * CW, 1, CW))
        return up[a:max(b, a + 1)].max(), low[a:max(b, a + 1)].min()

    def sides(s, cell, k, by):
        """The same for a whole row of places: how far on the side of +v, and on the side of -v."""
        r = [s.between(cell, max(0, a - by), min(1, a + by)) for a in k]
        return np.array([max(a, 0) for a, _ in r]), np.array([max(-b, 0) for _, b in r])


class Leaf:
    """Stands in for Outline where nobody has the picture of the needles: a smooth leaf."""
    def between(s, cell, u0, u1): w = .66 * math.sin(math.pi * min(max((u0 + u1) / 2, .5 * u0 + .2), .5) ** .8); return w, -w
    def sides(s, cell, k, by): w = np.array([s.between(cell, a, a)[0] for a in k]); return w, w


def cell_uv(cell, u, v):
    """u along the branch, 0 to 1. v from -1, the lower edge of the cell, to 1."""
    row, col = cell
    return np.stack([(col * CW + np.asarray(u) * REACH / LONG * CW) / SHEET, 1 - (row + .5 - np.asarray(v) / 2) * CH / SHEET], -1)


class Shape:
    """Triangles with everything the game wants to know about their corners."""
    def __init__(s): s.p, s.n, s.uv, s.sway, s.what, s.f, s.count = [], [], [], [], [], [], 0

    def sheet(s, p, n, uv, sway, what, flip=False):
        """A net of rows by columns."""
        r, c = p.shape[:2]; i = (np.arange(r - 1)[:, None] * c + np.arange(c - 1)[None]).ravel() + s.count
        f = np.stack([np.stack([i, i + c, i + c + 1], -1), np.stack([i, i + c + 1, i + 1], -1)], 1).reshape(-1, 3)
        s.add(p.reshape(-1, 3), n.reshape(-1, 3), uv.reshape(-1, 2), sway.reshape(-1, 2), what, f[:, ::-1] if flip else f)

    def add(s, p, n, uv, sway, what, f):
        s.p.append(p); s.n.append(unit(n)); s.uv.append(uv); s.sway.append(sway); s.what.append(np.full(len(p), what)); s.f.append(f); s.count += len(p)

    def done(s):
        s.p, s.n, s.uv, s.sway, s.what, s.f = (np.concatenate(a) for a in (s.p, s.n, s.uv, s.sway, s.what, s.f))
        return s


class Branch:
    """The line a branch follows: out from the trunk, down with its age and the snow, and up again at its end."""
    def __init__(s, g, at, turn, long, old, sag, load):
        s.long, s.turn, s.phase, s.old, n = long, turn, g.random(), old, 13
        s.part = .62 * (1 - min(1, long / 1.05)) ** .8                     # a short branch is the outer end of a long one, or its needles would be tiny
        up = math.radians(mix(60, 6, min(1, old * 2.4)) - 24 * max(0, old - .3) * sag + g.normal(0, 6))
        hang = math.radians((16 + 26 * old) * sag + 16 * load * min(1, long)); rise = math.radians(20 + 26 * old + g.normal(0, 6))
        k = np.linspace(0, 1, n); slope = up - hang * np.sin(np.minimum(k * 1.35, 1) * math.pi / 2) + (rise + hang * .35) * k ** 2.6
        side = np.cumsum(g.normal(0, .035, n)); side -= side[0]; a = turn + side * k
        d = np.stack([np.cos(a) * np.cos(slope), np.sin(a) * np.cos(slope), np.sin(slope)], -1)
        s.path = at + np.concatenate([[np.zeros(3)], np.cumsum((d[1:] + d[:-1]) / 2 * long / (n - 1), 0)]); s.way = d

    def at(s, u):
        x = np.clip(np.asarray(u, float), 0, 1) * (len(s.path) - 1); i = np.minimum(x.astype(int), len(s.path) - 2); k = (x - i)[..., None]
        p = s.path[i] * (1 - k) + s.path[i + 1] * k + np.maximum(np.asarray(u) - 1, 0)[..., None] * s.long * s.way[-1]
        return p, unit(s.way[i] * (1 - k) + s.way[i + 1] * k)

    def frame(s, u):
        p, d = s.at(u); side = unit(np.cross(d, [0, 0, 1.]))
        return p, d, side, np.cross(side, d)

    def on_cell(s, k):
        """Where `k` along the branch lies along a cell."""
        return s.part + (1 - s.part) * np.asarray(k, float)

    def sway(s, p):
        far = np.hypot(p[..., 0] - s.path[0, 0], p[..., 1] - s.path[0, 1]) / 3
        return np.stack([np.clip(far, 0, 1), np.full(p.shape[:-1], s.phase)], -1)


def puff(p, n, axis, out=.62, up=.34):
    """Needles look to all sides. So a card is lit as part of a round crown, and not as the flat thing it is."""
    r = (p - axis) * np.array([1, 1, 0])
    return unit(unit(r) * out + np.array([0, 0, up]) + n * .4)


def axis_at(tree_axis, p):
    a = tree_axis(p[..., 2])
    return np.stack([a[..., 0], a[..., 1], p[..., 2]], -1)


def faces(p):
    """Which way a net of points faces, taken from its shape."""
    a, b = np.gradient(p, axis=0), np.gradient(p, axis=1)
    return unit(np.cross(a, b))


def tube(shape, path, radius, sides, phase, what=WOOD, around=1., repeat=None):
    """Round wood along a path, with the strip of bark on it."""
    d = unit(np.gradient(path, axis=0)); ref = np.array([1., 0, 0]) if abs(d[0][0]) < .8 else np.array([0, 1., 0])
    s = unit(np.cross(d, ref)); t = np.cross(d, s); a = np.arange(sides + 1) / sides * 2 * math.pi
    n = s[:, None] * np.cos(a)[None, :, None] + t[:, None] * np.sin(a)[None, :, None]; p = path[:, None] + n * np.asarray(radius)[:, None, None]
    l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); girth = 1.25 if repeat is None else repeat
    across = (SHEET - BARK + 3 + np.arange(sides + 1) / sides * around * (BARK - 6)) / SHEET
    uv = np.stack([np.broadcast_to(across, p.shape[:2]), np.broadcast_to((l / (girth * 8))[:, None], p.shape[:2])], -1)
    shape.sheet(p, n, uv, phase(p) if callable(phase) else np.zeros(p.shape[:2] + (2,)), what)


# -------------------------------------------------------------------------------------------------- what a branch carries

def width(b, wide):
    """Meters from the axis to the edge of a cell, for a branch whose needles are `wide` times as wide as in the picture."""
    return b.long / (1 - b.part) * wide * (CH / 2 / CW * LONG) / REACH


def drop(off, v, roof):
    """How far the needles hang at `off` meters beside the axis: a branch is a roof with soft eaves."""
    return roof * off * (.45 + .55 * v)


def spray_card(shape, b, cell, rows, roof, wide, outline, tree_axis, start=.0, mirror=1):
    """Needles seen from above: a leaf of them along the branch, its two halves hanging like a roof."""
    k = np.linspace(start, 1.02, rows + 1); p, d, side, up = b.frame(k); W = width(b, wide); c = b.on_cell(k); right, left = outline.sides(cell, c, .75 / rows * (1 - b.part))
    P, N, UV = [], [], []
    for edge in (-1, 0, 1):
        v = np.clip((left if edge < 0 else right) + .03, .05, 1) * abs(edge); off = v * W
        P.append(p + side * (edge * mirror * off)[:, None] - up * drop(off, v, roof)[:, None])
        N.append(unit(up + side * (edge * mirror * roof * .9))); UV.append(cell_uv(cell, c, edge * v))
    P, N, UV = (np.stack(a, 1) for a in (P, N, UV))
    shape.sheet(P, puff(P, N, axis_at(tree_axis, P)), UV, b.sway(P), NEEDLES)


def curtain_card(shape, b, cell, rows, tilt, tall, outline, tree_axis, lift=.0):
    """Twigs that hang from the branch, a little to one side of it."""
    k = np.linspace(.04, 1.0, rows + 1); p, d, side, up = b.frame(k); H = b.long / (1 - b.part) * tall * (CH / CW * LONG) / REACH; c = b.on_cell(k)
    low = np.array([outline.between(cell, max(0, a - .6 / rows), min(1, a + .6 / rows))[1] for a in c]) - .02
    down = unit(np.array([0, 0, -1.]) + side * tilt + d * .12); hi = np.full(rows + 1, STEM + .1)
    P = np.stack([p - down * ((hi - STEM + lift) / 2 * H)[:, None], p + down * ((STEM - low) / 2 * H)[:, None]], 1)
    UV = np.stack([cell_uv(cell, c, hi), cell_uv(cell, c, low)], 1)
    shape.sheet(P, puff(P, np.zeros_like(P), axis_at(tree_axis, P), .9, .1), UV, b.sway(P), NEEDLES)


def rib_card(shape, b, cell, u, roof, wide, tall, outline, tree_axis, middle=.5):
    """Twigs that hang across the branch, so it is full also for whoever looks along it. Both its ends are the thin end of a row of twigs."""
    p, d, side, up = b.frame(np.array([u])); W = width(b, wide); right, left = outline.sides(cell, [b.on_cell(u)], .12); H = b.long / (1 - b.part) * tall * (CH / CW * LONG) / REACH
    w = np.array([-left[0], 0, right[0]]) * .96; off = np.abs(w) * W; hang = (1, 1 - cell[1]); over = np.array([1.01, middle, 1.01])
    top = p + side * (np.sign(w) * off)[:, None] - up * drop(off, np.abs(w), roof)[:, None]; low = np.array([-.05, outline.between(hang, middle - .05, middle + .25)[1] - .02, -.05]) * [1, 1, 1]
    down = unit(np.array([0, 0, -1.]) + d[0] * .16); P = np.stack([top - down * (.05 * H), top + down * ((STEM - low) / 2 * H)[:, None] * .82], 1)
    UV = np.stack([cell_uv(hang, over, np.full(3, STEM + .1)), cell_uv(hang, over, low)], 1); shape.sheet(P, puff(P, np.zeros_like(P) + d, axis_at(tree_axis, P), .8, .15), UV, b.sway(P), NEEDLES)


def core_cards(shape, spine, h, reach, high, turn, many, phase):
    """Dark needles close to the trunk, or you would look right through the tree: whole sprays that hang down along it."""
    at, foot = spine(h + high * .62), spine(h - high * 1.15)
    for i in range(many):
        a = turn + i * math.pi / many; side = np.array([math.cos(a), math.sin(a), 0]); w = reach * .62; out = np.array([-side[1], side[0], .25])
        P = np.array([[q - side * w, q + side * w] for q in (at, foot)]); UV = np.array([[cell_uv((0, i & 1), u, -.80), cell_uv((0, i & 1), u, .80)] for u in (.04, 1.02)])
        sway = np.zeros((2, 2, 2)); sway[..., 0] = reach * .10; sway[..., 1] = phase; shape.sheet(P, np.broadcast_to(out, P.shape), UV, sway, NEEDLES)


def snow_on(shape, b, much, high, roof, wide, outline, mirror, level, under, a=.05, z=1.0):
    """
    Old snow on a branch. Its net lies on the needles and rises with how thick the snow is in the picture. `much`, 0 to 1, is
    how much of it there is, `high` how many meters the thickest spot rises. `level` is 2 for what you ski past, 1 for what is
    higher up and 0 for the light copy. `under` is how many bends the needles below it have: it has to follow those.
    """
    rows, cols = [(2, 2), (3, 2), (6 if b.long > .8 else 4, 4)][level]; k = np.linspace(a, z, rows + 1); K = np.linspace(0, 1.02, under + 1); c = b.on_cell(k); W = width(b, wide); thin = 1 - much
    p, side, up = (np.stack([np.interp(k, K, q[:, c]) for c in range(3)], 1) for q in (lambda f: (f[0], f[2], f[3]))(b.frame(K)))
    shift, turn = (b.load * 7919 % 1 - .6) * .12 * (1 - b.part), 1 if b.load * 104729 % 1 < .5 else -1              # or every branch would carry the same lumps
    e = np.linspace(-1, 1, cols + 1); e = np.sign(e) * np.abs(e) ** .85 * .70; P, UV = [], []                     # the snow ends at 0.7 of the cell's half
    for v in e:
        off = abs(v) * W; t = np.clip((outline.thick(c + shift, np.full(len(k), v * turn)) - thin * .55) / (1 - thin * .55), -.1, 1)
        rise = np.maximum(high * np.sqrt(np.maximum(t, 0)) * 1.15, .012); rise = np.full(len(k), -.006) if abs(v) > .69 else np.where((k <= a) | (k >= z), .004, rise); P.append(p + side * (np.sign(v) * mirror * off) - up * drop(off, abs(v), roof) + np.array([0, 0, 1.]) * rise[:, None]); UV.append(cell_uv((2, 0), np.clip(c + shift, 0, 1.04), np.full(len(k), v * turn)))
    P, UV = np.stack(P, 1), np.stack(UV, 1); n = faces(P); n = n * (np.sign(n[..., 2].mean()) or 1); shape.sheet(P, unit(n + np.array([0, 0, .35])), UV, b.sway(P), .8 + .2 * much)


# ------------------------------------------------------------------------------------------------------------- a whole tree

def leaf(shape, b, wide, roof, tall, both=True):
    """A branch in three triangles, for shadows: its needles from above, and with `both` also what hangs from it."""
    p, d, side, up = b.frame(np.array([0, .5, 1.])); W = width(b, wide) * .62; H = b.long * tall * .26
    P = np.stack([p[0], p[1] + side[1] * W - up[1] * drop(W, .62, roof), p[2], p[1] - side[1] * W - up[1] * drop(W, .62, roof), p[1] - np.array([0, 0, H])])
    shape.add(P, np.broadcast_to([0, 0, 1.], P.shape), np.zeros((5, 2)), np.zeros((5, 2)), NEEDLES, shape.count + np.array([[0, 1, 2], [0, 2, 3], [0, 4, 2]][:3 if both else 2]))


def grow(kind, outline, fine=True, slim=False):
    """
    One tree. `fine` is the one you ski past, the other has the same branches with fewer corners. `slim` is only good for
    shadows: 1 for baking, 2 for shadows thrown while you play, which are so soft that a few large branches will do.
    """
    outline = outline or Leaf()
    o = KINDS[kind]; g = np.random.default_rng(o['seed']); H, wide, foot = o['tall'], o['wide'], o['foot']; gone, fork = o.get('dead', False), o.get('twin', False)
    s, extra = Shape(), np.random.default_rng(o['seed'] + 1000)                                # what only the fine one needs has dice of its own
    wob = g.normal(0, 1, (5, 2)) * .02 * np.array([.2, .6, 1, .8, .5])[:, None] * H / 12; lean = g.normal(0, .010, 2)

    def axis(z):
        z = np.asarray(z, float); k = np.clip(z / H, 0, 1) * 4; i = np.minimum(k.astype(int), 3); f = smooth(0, 1, k - i)[..., None]
        return wob[i] * (1 - f) + wob[i + 1] * f + lean * z[..., None]

    def spine(z): a = axis(z); return np.stack([a[..., 0], a[..., 1], np.asarray(z, float)], -1)
    def thick(z): return o['thick'] * (1 - np.clip(z / H, 0, 1)) ** .85 + .012

    # The trunk, with a foot that spreads, going down into the snow.
    top = H * (.86 if gone else .985); z = np.concatenate([[-.6, 0, .25, .7], np.linspace(1.5, top, 9 if fine else 4)])
    if slim > 1: z = np.array([-.3, .4, H * .5, top])
    r = np.array([thick(a) * (1 + .55 * math.exp(-max(a, 0) / .22)) for a in z]); tube(s, spine(z), r, 10 if fine else 4 if slim > 1 else 5, lambda p: np.zeros(p.shape[:2] + (2,)), repeat=1.1)
    # Some sides of a tree grew well for years and others did not, so its outline has bulges and notches.
    bumps = [(g.uniform(0, 6.28), g.uniform(foot, H), g.uniform(-.38, .30), g.uniform(.5, .9), g.uniform(.3, .8)) for _ in range(int(H * 1.7))]
    def bulge(a, z): return 1 + sum(k * math.exp(-(((a - b + math.pi) % (2 * math.pi) - math.pi) / w) ** 2 - ((z - h) / t) ** 2) for b, h, k, w, t in bumps)

    # Rings of branches, from the top down.
    branches, rings = [], []; h = H - (.50 if not gone else 1.3); crown = H - foot; ring = 0
    def one(b, main): b.main, b.load, b.cell, b.mirror, b.fat = main, g.random(), int(g.random() < .5), (1 if g.random() < .5 else -1), g.uniform(.85, 1.2); branches.append(b); return b
    while h > foot:
        t = (H - h) / crown; reach = (wide * min(1, t * 1.03) ** o['shape'] + .05) * (1 - .20 * smooth(.86, 1, t)) * (1 + g.normal(0, .06))
        many = max(3, int(o['each'] * (.72 + .38 * min(1, t * 3.5)) + g.random())); turn = ring * 2.4 + g.uniform(0, .5); rings.append((h, reach, turn, t))
        for i in range(many):
            a = turn + i / many * 2 * math.pi + g.normal(0, .20); l = reach * min(1.3, g.uniform(.66, 1.14) * bulge(a, h) * (.55 if g.random() < .10 else 1.28 if g.random() < .07 else 1)); skip = g.random() < o['gaps']
            if 'flag' in o: l *= 1 - o['flag'] * (.5 + .5 * math.cos(a - STORM)) * smooth(.95, .5, t)
            b = one(Branch(g, spine(h + g.normal(0, .07)), a, max(.13, l), t, o['sag'], o['load']), True); b.skip = skip and t > .12
        # Weak ones between the rings.
        for i in range(0 if gone or t < .06 else int(g.integers(1, 4))):
            z0 = h - o['ring'] * g.uniform(.25, .8); a = g.uniform(0, 2 * math.pi)
            b = one(Branch(g, spine(z0), a, max(.14, reach * g.uniform(.35, .72)), t, o['sag'], o['load']), False); b.skip = g.random() < .08
        h -= o['ring'] * (.74 + .26 * min(1, t * 4)) * g.uniform(.86, 1.14); ring += 1

    for h, reach, turn, t in ([] if gone or slim else rings):
        if t > .05: core_cards(s, spine, h, reach, o['ring'] * 1.5, turn, 3 if fine else 2, g.random())
    n_slim = 0
    for b in branches:
        high = b.path[0, 2]; level = (2 if high < NEAR_EYES else 1) if fine else 0
        if gone or b.skip:                                                                     # only wood is left of it
            if slim: continue
            if b.main or gone: spray_card(s, b, (3, 0), 3 if fine else 1, .1, 1.0, outline, axis, mirror=b.mirror)
            if fine and b.main and b.long > .5: k = np.linspace(0, .75, 4); tube(s, b.at(k)[0], np.linspace(.016, .004, 4) * (.5 + .4 * b.long), 3, b.sway)
            if gone and b.main and b.load < .45 and b.long > .5: snow_on(s, b, .6, .045, 0, .30, outline, b.mirror, 1 if fine else 0, 3 if fine else 1, .0, .7)
            continue
        big = b.long > .85; stout = mix(1.30, 1.16, min(1, b.long / 1.1)) * b.fat; roof = mix(.30, .72, min(1, b.old * 1.4))      # short branches are wide for their length
        tall = mix(.85, 1.18, min(1, b.old * 1.5)) * mix(1.1, 1, min(1, b.long / 1.1))
        if slim:
            if slim > 1 and b.main: n_slim += 1
            if b.main and (slim == 1 or n_slim % 3 == 0): leaf(s, b, stout * (1 if slim == 1 else 1.7), roof, tall * slim, slim == 1)
            continue
        # Snow stays on what is flat and long enough, and much more on the side the storms come from.
        west = .5 + .5 * math.cos(b.turn - STORM); want = o['load'] * mix(.34 + 1.0 * west ** 1.3, 1, smooth(.5, .9, o['load'])) * smooth(.02, .22, b.old + .05)
        white = b.long > .26 and b.load < want
        if level:
            rows = (4 if big else 3) if level == 2 else 2; spray_card(s, b, (0, b.cell), rows, roof, stout, outline, axis, mirror=b.mirror)
            curtain_card(s, b, (1, b.cell), 3 if level == 2 and big else 2, .22 * b.mirror, tall, outline, axis)
            if b.main:
                for u in ((.34, .66) if b.long > .45 else (.5,)): rib_card(s, b, (0, b.cell), u + extra.normal(0, .03), roof, stout, tall * .9, outline, axis, extra.uniform(.35, .6))
            if b.main and big and level == 2 and not white:                                   # smaller branches leave it to both sides
                for q in (-1, 1):
                    u = extra.uniform(.16, .42); c = Branch(extra, b.at(np.array(u))[0], b.turn + q * extra.uniform(.5, .85), b.long * extra.uniform(.42, .62), min(1, b.old + .1), o['sag'], o['load']); c.phase = b.phase
                    c.path = c.path + np.array([0, 0, -.02]); far = np.hypot(*(c.path[0, :2] - b.path[0, :2])); c.sway = lambda p, c=c, far=far, b=b: np.stack([np.clip((far + np.hypot(p[..., 0] - c.path[0, 0], p[..., 1] - c.path[0, 1])) / 3, 0, 1), np.full(p.shape[:-1], b.phase)], -1)
                    spray_card(s, c, (0, 1 - b.cell), 1, roof, 1.35, outline, axis, mirror=q)
                k = np.linspace(0, .6, 3); tube(s, b.at(k)[0] - np.array([0, 0, .012]), np.linspace(.019, .006, 3) * (.5 + .35 * b.long), 3, b.sway)
        elif b.main:
            rows = 1; spray_card(s, b, (0, b.cell), rows, roof, stout * 1.08, outline, axis, mirror=b.mirror)
            for q in (-1, 1): curtain_card(s, b, (1, b.cell if q > 0 else 1 - b.cell), 1, .26 * q, tall * (1.1 if q > 0 else .95), outline, axis)
            if b.long > .5: rib_card(s, b, (0, b.cell), .55, roof, stout * 1.1, tall, outline, axis)
        if white and (fine or b.main):
            much = np.clip(.30 + .35 * o['load'] + .45 * (1 - b.load / max(want, .01)), 0, 1)
            snow_on(s, b, much, (.035 + .075 * min(1.4, b.long)) * (.7 + .5 * o['load']) * extra.uniform(.85, 1.2), roof, stout, outline, b.mirror, level, rows)

    # The top: a straight shoot, seen from two sides.
    for (dx, dz) in ([] if gone or slim else [(0, 0)] + ([(.34, -.9)] if fork else [])):
        base = spine(H - 1.02 + dz) + np.array([dx, dx * .3, 0]); l = 1.06; many, n = (3, 3) if fine else (2, 2)
        for q in range(many):
            a = q * math.pi / many + .3; side = np.array([math.cos(a), math.sin(a), 0]); k = np.linspace(0, 1, n); p = base + np.array([0, 0, 1.]) * (k * l)[:, None]; w = .27 * l
            P = np.stack([p - side * w * .5, p + side * w * .5], 1); v0, v1 = .5 - .33, .5 + .33
            UV = np.stack([np.stack([(CW + k * REACH / LONG * CW) / SHEET, np.full(n, 1 - (3 * CH + CH / 2 * v) / SHEET)], -1) for v in (v1, v0)], 1)
            out = np.broadcast_to(np.cross(side, [0, 0, 1.]), P.shape); mid = np.broadcast_to(base * [1, 1, 0], P.shape) + P * [0, 0, 1]
            s.sheet(P, puff(P, out * .5, mid, .8, .3), UV, np.zeros(P.shape[:2] + (2,)), NEEDLES)
    # Dead lower branches, gray and thin.
    for i in range(0 if slim else o.get('bare', 0) if fine else o.get('bare', 0) // 2):
        z0 = g.uniform(.35, max(foot + .4, 1.2)); b = Branch(g, spine(z0), g.uniform(0, 6.28), g.uniform(.5, 1.25), .9, .5, .2); spray_card(s, b, (3, 0), 3 if fine else 1, .1, 1, outline, axis)
    s.done(); s.axis = axis; s.tall = H; s.kind = kind; return s


# -------------------------------------------------------------------------------------------------------- its own shade

def shade(s, density=7., cell=.14):
    """How much of the sky, the sun and the light from the snow below gets to every corner past the rest of the tree."""
    lo = s.p.min(0) - .5; hi = s.p.max(0) + .5; n = np.ceil((hi - lo) / cell).astype(int) + 1; grid = np.zeros(n)
    a, b, c = (s.p[s.f[:, i]] for i in range(3)); area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; what = s.what[s.f[:, 0]]
    g = np.random.default_rng(1); many = np.maximum((area * 900).astype(int), 2); t = np.repeat(np.arange(len(area)), many); r1, r2 = np.sqrt(g.random(len(t))), g.random(len(t))
    q = a[t] * (1 - r1)[:, None] + b[t] * (r1 * (1 - r2))[:, None] + c[t] * (r1 * r2)[:, None]
    solid = np.where(what == SNOW, .8, np.where(what == WOOD, 1., .55)); i = ((q - lo) / cell).astype(int); np.add.at(grid, tuple(i.T), (area / many * solid)[t]); grid *= density / 10 / cell ** 2

    def through(d, far, start=.16):
        """What is left of light from the direction d at every corner."""
        sum_ = np.zeros(len(s.p)); p0 = s.p + s.n * .07
        for k in np.arange(start, far, cell):
            q = ((p0 + d * k - lo) / cell).astype(int); ok = ((q >= 0) & (q < n)).all(1); q = np.clip(q, 0, n - 1); sum_ += np.where(ok, grid[q[:, 0], q[:, 1], q[:, 2]], 0)
        return np.exp(-sum_)
    up, down, wu, wd, N = np.zeros(len(s.p)), np.zeros(len(s.p)), 1e-6, 1e-6, 44
    for i in range(N):
        z = 1 - 2 * (i + .5) / N; r = math.sqrt(1 - z * z); f = i * 2.39996; d = np.array([math.cos(f) * r, math.sin(f) * r, z]); T = through(d, 2.6); k = .55 + .45 * (s.n @ d)
        if z > 0: up += T * k; wu += 1
        else: down += T * k; wd += 1
    sun = np.mean([through(unit(SUN + np.random.default_rng(j).normal(0, .03, 3)), 4.) for j in range(3)], 0)
    return np.clip(up / wu / .62, 0, 1), np.clip(sun, 0, 1), np.clip(down / wd / .62, 0, 1)
