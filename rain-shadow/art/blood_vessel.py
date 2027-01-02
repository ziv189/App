# The great artery of the dive "Blood" (src/view/flow/blood.js), seen from inside: one trunk, a fork, two branches.
#
#   python art/blood_vessel.py public/real [folder for work files]
#
# Nothing of it was scanned. It is grown the way such a wall lies when the vessel isn't stretched: long folds with sharp creases that
# wander and run into each other, soft rings across, here and there the mouth of a small side branch, and a fork whose edge is as
# thin and round as it is in a real one. Everything is measured in the width of the trunk: its radius is 1.
#
# The file blood.json: { extra: { lines, far }, parts: [vessel] }
#   lines   the middle of the trunk with the branch we take, and of the other branch: [x, y, z, radius], every `STEP`
#   place   Uint16 x 3, * size / 65535 + low. We begin near 0 and look along -z.
#   normal  Int8 x 3, into the hollow.
#   uv      Uint16 x 2: once around is 1, and along in widths, * uvRange[2] / 65535 + uvRange[0 and 1]
#   kind    Uint8 x 4: open 255 .. hidden in a crease 0; how far along, / 255 * far; how plain it is (0 at the fork, where the picture of
#           the wall would not meet itself); 255 in the mouths of side branches
# and blood_wall.webp, what is too fine for the net: in red and green how the surface leans, in blue small vessels in the wall.

import json, os, sys, time
import numpy as np
import bpy
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from heart_kit import Grid, join
from tight import Numbers, tight

T0 = time.time()
say = lambda *a: print(f'{time.time() - T0:6.1f} s', *a, flush=True)
unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)
soft = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
STEP = 0.1
H = 0.05            # of the grid
FACES = 47000
FORK = 10.6         # how far along it is

# Where it goes, and how wide it is there.
TRUNK = np.array([(0, 0, 1.5), (0, 0, 0), (0, 0, -2), (.1, .1, -4), (.55, .35, -6), (1.15, .45, -8), (1.6, .2, -10), (1.9, -.05, -11.2)])
OURS = np.array([(2.55, -.1, -12.6), (3.6, .1, -14.1), (4.7, .55, -15.6), (5.5, 1.1, -17.4), (5.9, 1.5, -19.4), (6., 1.6, -21.4)])
OTHER = np.array([(1.6, .2, -10), (1.75, .1, -11.2), (1.2, -.35, -12.7), (.1, -.9, -14.1), (-1.2, -1.6, -15.4), (-2.6, -2.3, -16.6)])


def curve(p):
    """Smooth through all points, in even steps."""
    p = np.array(p, float); q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]); out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]; k = [0]
        for u, v in ((a, b), (b, c), (c, d)): k.append(k[-1] + np.linalg.norm(v - u) ** .5)
        t = np.linspace(k[1], k[2], 200, endpoint=False)[:, None]; L = lambda u, v, s, e: (u * (e - t) + v * (t - s)) / (e - s)
        ab, bc, cd = L(a, b, k[0], k[1]), L(b, c, k[1], k[2]), L(c, d, k[2], k[3]); out.append(L(L(ab, bc, k[0], k[2]), L(bc, cd, k[1], k[3]), k[1], k[2]))
    out = np.concatenate(out + [p[-1:]]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]); n = int(s[-1] / .02)
    return np.stack([np.interp(np.arange(n) * .02, s, out[:, i]) for i in range(3)], 1)


def frames(p):
    """Two directions across at every point, turning as little as they can."""
    t = unit(np.gradient(p, axis=0)); a = np.zeros_like(p); a[0] = (1, 0, 0)
    for i in range(1, len(p)): v = a[i - 1] - t[i] * (a[i - 1] @ t[i]); a[i] = v / np.linalg.norm(v)
    return a, np.cross(t, a), t


rnd = np.random.default_rng(11)
NET = rnd.normal(0, 1, (6, 64, 64))
NET = np.stack([ndimage.spline_filter(n, 3, mode='grid-wrap') for n in NET])


def hills(k, x, y):
    """Soft lumps, about -1 to 1. `x` in whole turns comes back to where it was after 64."""
    return ndimage.map_coordinates(NET[k], [np.mod(x, 64), np.mod(y, 64)], order=3, mode='grid-wrap', prefilter=False) * .8


def wall(a, s, fork):
    """How far the folds stand into the hollow at the angle `a` (0 to 1) so far along. `fork`: how near it is."""
    turn = a + .035 * hills(0, a * 8, s * .33) + .012 * np.sin(s * .7)
    # Long folds: round backs, sharp creases between them. They come and go.
    f = turn * 11 + .55 * hills(1, a * 8, s * .5); long = 1 - np.abs(np.sin(np.pi * f)) ** .62; back = .5 + .5 * np.sin(2 * np.pi * (np.floor(f) % 11) * .37)
    much = (.045 + .05 * back) * soft(-.9, .7, hills(2, a * 8, s * .36) + .25)
    fine = 1 - np.abs(np.sin(np.pi * (turn * 29 + .8 * hills(3, a * 16, s * .8)))) ** .7
    # Rings: every one a soft bulge, and never the whole way around with the same strength.
    r = s / .46 + .3 * hills(4, a * 4, s * .3) + .12 * hills(5, a * 16, s * .7); ring = 1 - np.abs(np.sin(np.pi * r)) ** .6
    strong = .028 + .05 * soft(-.8, .9, hills(2, a * 4 + 20, s * .55))
    lump = .05 * hills(3, a * 8 + 30, s * .6)
    return ((long - .5) * -much * -1 + (fine - .5) * .014 + (ring - .5) * strong) * (1 - .55 * fork) + lump, np.clip(long * much * 11 + ring * strong * 8, 0, 1)


def main(out, work):
    a = curve(np.concatenate([TRUNK, OURS])); b = curve(OTHER); lines = [a, b]; say('ours is', len(a) * .02, 'the other', len(b) * .02)
    begin = np.linalg.norm(a - b[0], axis=1).argmin() * .02                       # where the other one leaves, along ours
    wide_a = lambda s: 1.04 - .25 * soft(FORK - .6, FORK + 2, s) - .2 * soft(FORK + 3.5, FORK + 9, s)
    wide_b = lambda s: .86 - .1 * soft(1, 5, s) - .1 * soft(3, 7, s)
    G = Grid(np.minimum(a.min(0), b.min(0)) - 1.45, np.maximum(a.max(0), b.max(0)) + 1.45, H); say('grid', G.n, G.n.prod())
    X = np.stack([x.ravel() for x in np.meshgrid(*G.ax, indexing='ij')], 1).astype(np.float32)
    far = np.full(len(X), 1.2, np.float32); parts = []
    along = []
    for k, p in enumerate(lines):
        tree = cKDTree(p); d, i = tree.query(X, distance_upper_bound=1.45, workers=3); ok = np.isfinite(d); A, B, _ = frames(p)
        i = i[ok]; v = X[ok] - p[i]; ang = np.arctan2((v * B[i]).sum(1), (v * A[i]).sum(1)) / (2 * np.pi) % 1; s = i * .02 + (begin if k else 0)
        near = np.exp(-((s - FORK - .7) / 1.6) ** 2); w, crease = wall(ang + .3 * k, s, near)
        r = (wide_b(i * .02) if k else wide_a(s)) - w; f = far.copy(); f[ok] = (d[ok] - r) * .9
        if k: f[ok] = np.maximum(f[ok], (.25 - (i * .02)) * .5)                              # its first bit is inside ours anyway
        parts.append(f.reshape(G.n)); say('tube', k)
    field = join(parts[0], parts[1], .22)
    # Mouths of small side branches.
    mouths = []
    A, B, _ = frames(a)
    for s, ang, r in [(1.6, .62, .17), (3.9, .13, .22), (5.7, .78, .15), (7.6, .42, .24), (9.3, .93, .16), (13.9, .55, .17), (16., .08, .15)]:
        i = int(s / .02); t = 2 * np.pi * ang; way = A[i] * np.cos(t) + B[i] * np.sin(t); q = a[i] + way * wide_a(np.array(s)) * .7; lean = unit(way + .5 * unit(a[i + 5] - a[i])); pts = q + lean * np.linspace(0, 1.5, 12)[:, None]
        field = join(field, G.tube(pts, r * np.linspace(1.05, .8, 12), far=.8), .16); mouths.append((q + lean * .55, r))
    field = ndimage.gaussian_filter(field, .55)
    v, f = G.net(field); say('net', len(v), len(f))
    # Cut off the ends, so that there are holes.
    T = unit(np.gradient(a, axis=0)); its = cKDTree(b).query(v)[0] < cKDTree(a).query(v)[0]; keep = ((v - a[12]) @ T[12] > 0) & ((v - a[-12]) @ T[-12] < 0) & ~(its & ((v - b[-12]) @ unit(b[-12] - b[-30]) > 0))
    f = f[keep[f].all(1)]
    me = bpy.data.meshes.new('v'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('v', me); bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, FACES / len(f))
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
    v = np.array([x.co for x in me.vertices]); f = np.array([t.vertices for t in me.loop_triangles])
    n = -G.slope(field, v); say('decimated', len(v), len(f))
    # Triangles look into the hollow, as the corners do.
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); turn = (c * n[f].mean(1)).sum(1) < 0; f[turn] = f[turn][:, ::-1]
    light = np.zeros(len(v))
    for d, w in ((.04, .2), (.09, .3), (.18, .3), (.4, .2)): light += w * np.clip(-G.at(field, v + n * d) / (d * .9), 0, 1)
    light = soft(.15, .97, light)
    fa, fb = G.at(parts[0], v), G.at(parts[1], v)
    d, i = cKDTree(b).query(v); light *= 1 - soft(len(b) * .02 - 3.4, len(b) * .02 - .9, i * .02) * (fb < fa)          # the other branch ends in the dark
    which = (fb < fa).astype(int); plain = soft(.03, .3, np.abs(fa - fb))
    hole = np.zeros(len(v))
    for q, r in mouths: dist = np.linalg.norm(v - q, axis=1); hole = np.maximum(hole, soft(r * 2.1, r * .9, dist))
    # Every triangle belongs to one tube. Where the turn is over, its corners are there twice.
    tube = (which[f].sum(1) >= 2).astype(int); uv = []
    for k, p in enumerate(lines):
        A, B, _ = frames(p); i = cKDTree(p).query(v)[1]; q = v - p[i]; uv.append(np.stack([np.arctan2((q * B[i]).sum(1), (q * A[i]).sum(1)) / (2 * np.pi) % 1, i * .02 + (begin if k else 0)], 1))
    U = np.stack([uv[k][f[i]] for i, k in enumerate(tube)]); over = U[:, :, 0].max(1) - U[:, :, 0].min(1) > .5; U[:, :, 0] += (U[:, :, 0] < .5) & over[:, None]
    far_ = len(a) * .02; rows = np.concatenate([v[f].reshape(-1, 3), n[f].reshape(-1, 3), U.reshape(-1, 2), np.stack([light, np.clip(0, 0, 0) + light * 0, plain, hole], 1)[f].reshape(-1, 4)], 1); rows[:, 9] = np.clip(rows[:, 7] / far_, 0, 1)
    low = v.min(0); size = float((v.max(0) - low).max()); us = float(max(U[..., 0].max(), U[..., 1].max()))
    P = np.round((rows[:, :3] - low) / size * 65535); N = np.round(rows[:, 3:6] * 127); W = np.round(rows[:, 6:8] / us * 65535); K = np.round(rows[:, 8:12] * 255); all_ = np.concatenate([P, N, W, K], 1).astype(np.int32)
    _, first, back = np.unique(all_, axis=0, return_index=True, return_inverse=True); order = np.argsort(first); rank = np.empty(len(order), int); rank[order] = range(len(order)); all_ = all_[first[order]]; index = rank[back.ravel()].reshape(-1, 3)
    index, all_ = neighbors(index, all_)
    say('corners', len(all_), 'triangles', len(index)); every = int(STEP / .02)
    extra = {'step': STEP, 'far': far_, 'fork': FORK, 'begin': float(begin), 'lines': [np.concatenate([p[::every], np.asarray(w(np.arange(len(p))[::every] * .02))[:, None]], 1).round(4).tolist() for p, w in zip(lines, (wide_a, wide_b))]}
    tight({'extra': extra, 'parts': [{'material': 'vessel', 'corners': len(all_), 'faces': len(index), 'low': low.tolist(), 'size': size, 'uvRange': [0, 0, us],
           'place': Numbers(all_[:, :3], 'u2', 3), 'normal': Numbers(all_[:, 3:6], 'i1', 3), 'uv': Numbers(all_[:, 6:8], 'u2', 2), 'kind': Numbers(all_[:, 8:], 'u1', 4), 'index': Numbers(index, 'u4' if len(all_) > 65535 else 'u2', 3)}]}, os.path.join(out, 'blood.json'))


def neighbors(f, rows):
    """Triangles in an order that packs well and that the chip likes: along the tube."""
    o = np.argsort(rows[f].mean(1)[:, 7], kind='stable'); f = f[o]; _, first = np.unique(f.ravel(), return_index=True); new = np.argsort(np.argsort(first)); return new[f], rows[np.argsort(first)]


def picture(out):
    """The wall from near, 1 across and 1 along, and it repeats to all sides."""
    from PIL import Image, ImageDraw
    W, Hh = 1024, 1024; r = np.random.default_rng(5); blur = lambda a, x, y: ndimage.gaussian_filter(a, (y, x), mode='wrap'); norm = lambda a: (a - a.mean()) / a.std()
    x, y = np.meshgrid(np.arange(W), np.arange(Hh)); wander = norm(blur(r.normal(size=(Hh, W)), 60, 60)) * 9 + norm(blur(r.normal(size=(Hh, W)), 18, 26)) * 3
    at = lambda a: ndimage.map_coordinates(a, [y, x + wander], order=1, mode='grid-wrap')
    fiber = at(norm(blur(r.normal(size=(Hh, W)), 1.6, 34))) + .8 * at(norm(blur(r.normal(size=(Hh, W)), 4.5, 90)))
    across = norm(blur(r.normal(size=(Hh, W)), 22, 3.2))
    # The cells of the lining: long spindles, side by side.
    n = 2600; c = r.random((n, 2)) * [W / 1, Hh / 3.2]; tile = np.concatenate([c + [i * W, j * Hh / 3.2] for i in (-1, 0, 1) for j in (-1, 0, 1)]); d = cKDTree(tile).query(np.stack([(x + wander).ravel(), (y / 3.2).ravel()], 1), k=2, workers=3)[0]; cell = soft(0, 5, d[:, 1] - d[:, 0]).reshape(Hh, W)
    h = fiber * .5 + across * .55 + blur(cell, 1, 1) * 1.1; gx, gy = np.roll(h, -1, 1) - np.roll(h, 1, 1), np.roll(h, -1, 0) - np.roll(h, 1, 0); lean = lambda g: np.clip(.5 - g * .33, 0, 1)
    # Small vessels: every one wanders on, splits, and thins out.
    S = 2; im = Image.new('F', (W * S, Hh * S), 0); pen = ImageDraw.Draw(im); todo = [(r.random() * W, r.random() * Hh, r.choice([-1, 1]) * np.pi / 2 + r.normal(0, .5), 3.4) for _ in range(9)]; turn = norm(blur(r.normal(size=(Hh, W)), 25, 25))
    while todo:
        px, py, a, w = todo.pop(); steps = int(r.integers(14, 34))
        for _ in range(steps):
            a += turn[int(py) % Hh, int(px) % W] * .1 + r.normal(0, .13); qx, qy = px + np.cos(a) * 7, py + np.sin(a) * 7
            for i in (-W, 0, W):
                for j in (-Hh, 0, Hh): pen.line([((px + i) * S, (py + j) * S), ((qx + i) * S, (qy + j) * S)], fill=float(min(1, .35 + w * .25)), width=max(1, int(round(w * S))))
            px, py, w = qx, qy, w * .992
        if w > .7: todo += [(px, py, a + r.uniform(.3, .7), w * .74), (px, py, a - r.uniform(.3, .7), w * .74)]
    thin = np.asarray(im.resize((W, Hh), Image.BOX)); thin = np.clip(blur(thin, .8, .8) * 1.1 + blur(thin, 4, 4) * .5, 0, 1)
    rgb = np.stack([lean(gx), lean(gy), thin], -1); im = Image.fromarray((rgb * 255 + .5).astype(np.uint8)).resize((512, 512), Image.LANCZOS); f = os.path.join(out, 'blood_wall.webp'); im.save(f, quality=84, method=6, exact=True); say('wall', os.path.getsize(f) // 1024, 'kB')


if __name__ == '__main__':
    out = sys.argv[1]; work = sys.argv[2] if len(sys.argv) > 2 else None
    picture(out)
    main(out, work)
