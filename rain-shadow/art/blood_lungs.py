# The airways of the dive "Blood" (src/view/flow/blood.js): a windpipe, its two branches, and everything that leaves them, down to ends as
# thin as a hair.
#
#   python art/blood_lungs.py <scan> public/real [folder for work files]
#
# The first forks are those of a real body: BodyParts3D, (c) The Database Center for Life Science, CC Attribution 4.0 International. What
# <scan> has to hold is said in heart.py. That scan stops where the airways get thinner than a few millimeters. So the rest
# grows here, the way M. H. Tawhai and others let airways grow (2000): the room that the scanned airways, arteries and veins of a lung fill is
# full of spots that want air. Every scanned end gets the spots next to it. It splits them into two halves, sends a branch part of the way to the
# middle of each, and every branch does the same again with its own half, until one spot is left. How thick a branch must be
# follows from how many ends hang on it (C. D. Murray, 1926).
#
# The file blood_lungs.json: { extra: { top, fork, ends }, parts: [airways] }, in meters as seen from the front, like heart.json.
#   place, normal   as in the other files, but what has grown is a ribbon that always shows you its broad side: `normal` is where it
#          runs to, `place` the middle of it
#   kind   Uint8 x 4: how much of the way the air has behind it here, the same 255 at all ends; how thick it is, in twentieths of a
#          millimeter; 128 on the skin of what was scanned, 0 and 255 on the two edges of a ribbon; a number of its own for every small tree

import json, os, sys, time
import numpy as np
import bpy
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from heart_kit import Grid, join, read
from tight import Numbers, tight

T0 = time.time()
say = lambda *a: print(f'{time.time() - T0:6.1f} s', *a, flush=True)
unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)
soft = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
H = 0.8
BIG = 14000          # triangles for what was scanned
SPOTS = 7000         # that want air, in both lungs
TIP = 0.26           # mm, how thick an end is
PART = 0.42          # of the way to the middle of its spots: so long is a branch


def parts_of(scan):
    parts = {}
    for l in open(os.path.join(scan, 'partof_element_parts.txt')):
        _, n, e = l.rstrip('\n').split('\t')[:3]; parts.setdefault(n, set()).add(e)
    return parts


def middle(G, a, step=1.8):
    """The middle line of everything hollow: slices of spots that are equally far from the top, and each knows the one before it."""
    w = np.argwhere(a < .1); num = np.full(G.n + 2, -1); num[tuple((w + 1).T)] = np.arange(len(w)); A, B, D = [], [], []
    for e in [(i, j, k) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1) if (i, j, k) > (0, 0, 0)]:
        o = num[tuple((w + 1 + e).T)]; ok = o >= 0; A.append(np.flatnonzero(ok)); B.append(o[ok]); D.append(np.full(ok.sum(), H * np.sqrt(np.dot(e, e))))
    A, B, D = map(np.concatenate, (A, B, D)); g = coo_matrix((D, (A, B)), (len(w), len(w))).tocsr(); d = dijkstra(g, directed=False, indices=int(np.argmin(-w[:, 1] * 1e6 + ((w - w[w[:, 1] == w[:, 1].max()].mean(0)) ** 2).sum(1)))); d = np.where(np.isfinite(d), d, -1)
    ring = np.floor(d / step).astype(int); same = (ring[A] == ring[B]) & (d[A] >= 0); _, l = connected_components(coo_matrix((np.ones(same.sum()), (A[same], B[same])), (len(w), len(w))), directed=False)
    ok = d >= 0; names = np.unique(l[ok]); new = np.full(l.max() + 1, -1); new[names] = np.arange(len(names)); l = np.where(ok, new[l], -1); n = len(names); m = np.bincount(l[ok], minlength=n); p = np.stack([np.bincount(l[ok], (G.low + w[ok] * H)[:, i], n) for i in range(3)], 1) / m[:, None]
    dist = np.bincount(l[ok], d[ok], n) / m; r = np.full(n, .5); np.maximum.at(r, l[ok], -a[tuple(w[ok].T)] + .2); up = np.full(n, -1); A, B = np.concatenate([A, B]), np.concatenate([B, A]); link = (ring[A] == ring[B] + 1) & ok[A] & ok[B]
    up[l[A[link]]] = l[B[link]]; o = np.argsort(dist); back = np.empty(n, int); back[o] = np.arange(n); up = np.where(up[o] >= 0, back[up[o]], -1); return p[o], r[o], up


class Growth:
    def __init__(self, rnd): self.p, self.up, self.rnd, self.own = [], [], rnd, []

    def add(self, p, up, own): self.p.append(p); self.up.append(up); self.own.append(own); return len(self.p) - 1

    def branch(self, at, here, way, spots, flat, own):
        """From point number `at` (it lies `here`, and its branch came this `way`) to all these spots. `flat`: across to the last fork."""
        if len(spots) == 0: return
        if len(spots) == 1: halves = [spots]
        else:
            # Split where they are spread most, but rather turned against the last fork.
            q = spots - spots.mean(0); q = q - np.outer(q @ way, way); w, V = np.linalg.eigh(q.T @ q / len(q)); across = V[:, 2] if w[2] > 1.7 * w[1] else unit(V[:, 2] + V[:, 1] * np.sign(V[:, 1] @ np.cross(way, flat) + 1e-9))
            side = q @ across; cut = np.median(side) * .7 + self.rnd.normal(0, .12) * side.std(); halves = [spots[side <= cut], spots[side > cut]]; flat = across
        for h in halves:
            if not len(h): continue
            to = h.mean(0) - here; far = np.linalg.norm(to); alone = len(h) == 1
            if far < 1.2: continue
            d = unit(to); c = d @ way; most = np.cos(1.15)
            if c < most and not alone: o = unit(d - way * c); d = way * most + o * np.sin(1.15)          # nobody turns back
            long = far * (.9 if alone else PART * self.rnd.uniform(.85, 1.15)); end = here + d * long
            # It leaves the way the last one went, and bends.
            mid = here + unit(way * .55 + d * .75) * long * .5; mid = mid + self.rnd.normal(0, .035, 3) * long; i = at
            if long > 5.5: i = self.add(mid * .75 + (here + end) * .125, i, own)
            i = self.add(end, i, own)
            if not alone: self.branch(i, end, unit(end - mid), h, flat, own)


def main(scan, out, work):
    names = parts_of(scan); folder = os.path.join(scan, 'bp3d/partof_BP3D_4.0_obj_99'); rnd = np.random.default_rng(3)
    there = lambda e: os.path.exists(os.path.join(folder, e + '.obj')); R = lambda e: read(os.path.join(folder, e + '.obj'))
    air = [e for e in sorted(names['tracheobronchial tree']) if there(e)]; say(len(air), 'pieces of the airways')
    # One closed skin.
    G = Grid((-142, -110, -108), (110, 246, 60), H); f = os.path.join(work, 'airways.npz')
    if os.path.exists(f): a = np.load(f)['a']
    else:
        a = np.full(G.n, 9., np.float32)
        for v, t in map(R, air):
            lo = np.clip(np.floor(G.to(v.min(0) - 6)).astype(int), 0, G.n - 2); hi = np.clip(np.ceil(G.to(v.max(0) + 6)).astype(int), lo + 2, G.n - 1)
            K = Grid(G.low + lo * H, G.low + hi * H, H); s = tuple(slice(i, i + n) for i, n in zip(lo, K.n)); x = a[s]; d = K.solid(v, t, .5)[tuple(slice(0, n) for n in x.shape)]; a[s] = join(x, d, 1.2)
        # The windpipe of the scan ends in the neck. Here it goes on, out of the picture.
        top = a[:, int((158 - G.low[1]) / H)]; i, k = np.nonzero(top < 0); mid = G.low + np.array([i.mean(), 0, k.mean()]) * H; low = a[:, int((120 - G.low[1]) / H)]; i, k = np.nonzero(low < 0); was = G.low + np.array([i.mean(), 0, k.mean()]) * H; lean = (mid - was) / 38; q = np.array([mid + lean * (y - 158) for y in np.arange(140, 250, 5)]); q[:, 1] = np.arange(140, 250, 5)
        a = join(a, G.tube(q, np.sqrt((top < 0).sum() * H * H / np.pi), far=9), 3.)
        np.savez(f, a=a)
    p, r, up = middle(G, a); n0 = len(p); kids = np.bincount(up[up >= 0], minlength=n0); say('middle lines', n0, 'ends', (kids == 0).sum())
    way = np.array([unit(p[i] - p[up[up[i]]] if up[i] > 0 and up[up[i]] >= 0 else np.array([0, -1., 0])) for i in range(n0)])
    # The room of each lung, and who brings the air to which part of it.
    grown = Growth(rnd); seeds = np.flatnonzero((kids == 0) & (r < 4.5)); seeds = [i for i in seeds if p[i][1] < 130]; busy = cKDTree(p[seeds]); last = 0
    along = np.zeros(n0)
    for i in range(n0):
        if up[i] >= 0: along[i] = along[up[i]] + np.linalg.norm(p[i] - p[up[i]])
    wide = np.flatnonzero(r > 4.8); thing = cKDTree(p[wide]); sides = [i for i in range(n0) if thing.query(p[i])[0] > 11 and r[i] < 4.2 and p[i][1] < 130 and kids[i] == 1 and up[i] >= 0 and along[i] // 9 != along[up[i]] // 9 and busy.query(p[i])[0] > 11]; say('ends', len(seeds), 'on the way', len(sides)); roots = np.array(seeds + sides); weight = np.array([1.] * len(seeds) + [1.3] * len(sides)); airy = cKDTree(p[(r < 5) & (p[:, 1] < 130)])
    for k, n in enumerate(('right lung', 'left lung')):
        c = np.concatenate([R(e)[0] for e in names[n] if there(e)]); L = Grid(c.min(0) - 30, c.max(0) + 30, 2.5); full = np.ones(L.n, bool); i = np.round(L.to(c)).astype(int); full[tuple(i.T)] = False
        body = ndimage.distance_transform_edt(full) * 2.5 < 21; body = ndimage.distance_transform_edt(body) * 2.5 > 8; q = L.low + np.argwhere(body) * 2.5; q = q[airy.query(q)[0] < 28]; q = q + rnd.uniform(-1.25, 1.25, q.shape); liters = len(q) * 2.5 ** 3
        m = int(SPOTS * (.53 if k == 0 else .47)); q = q[rnd.permutation(len(q))]; keep = []; gap = (liters / m) ** (1 / 3) * .87; near = cKDTree(q); off = np.zeros(len(q), bool)
        for i in range(len(q)):                              # not too close to each other
            if off[i]: continue
            keep.append(i); off[near.query_ball_point(q[i], gap)] = True
        q = q[keep]; mine = np.array([j for j, i in enumerate(roots) if (p[i][0] < -15) == (k == 0)]); d = np.linalg.norm(q[:, None] - p[roots[mine]][None], axis=2) * weight[mine]; who = mine[d.argmin(1)]; say(n, round(liters / 1e6, 2), 'liters', len(q), 'spots')
        for j in mine:
            g = q[who == j]; i = roots[j]
            if not len(g): continue
            w = way[i] if j < len(seeds) else unit(unit(g.mean(0) - p[i]) + way[i] * .5)
            grown.branch(-1 - i, p[i], w, g, unit(np.cross(w, [.3, .5, .8])), int(rnd.integers(256)))
    P = np.concatenate([p, np.array(grown.p)]); U = np.concatenate([up, [n0 + u if u >= 0 else -1 - u for u in grown.up]]).astype(int); own = np.concatenate([np.zeros(n0, int), grown.own]); n = len(P)
    # Nothing grows through the wide ones, nor into the way of who falls in between the lungs.
    bad = np.zeros(n, bool); dd, j = thing.query(P[n0:]); bad[n0:] = (dd < r[wide][j] + .4) | (np.linalg.norm(P[n0:, :2] - [-16, 20], axis=1) < 15)
    for i in range(n0, n): bad[i] |= bad[U[i]]
    new = np.cumsum(~bad) - 1; P, own, U = P[~bad], own[~bad], U[~bad]; U = np.where(U >= 0, new[U], -1); n = len(P); say('grew into the wide ones', bad.sum())
    # How thick: from the ends inward. What was scanned keeps its own.
    ends = np.ones(n, bool); ends[U[U >= 0]] = False; cube = np.where(ends, TIP ** 2.8, 0.)
    for i in range(n - 1, n0 - 1, -1): cube[U[i]] += cube[i]
    rr = np.concatenate([r, cube[n0:] ** (1 / 2.8)]); d = np.zeros(n); rest = np.zeros(n)
    for i in range(n):
        if U[i] >= 0: d[i] = d[U[i]] + np.linalg.norm(P[i] - P[U[i]])
        if i >= n0: rr[i] = min(rr[i], rr[U[i]] * (.75 if U[i] < n0 else 1))
    for i in range(n - 1, 0, -1):
        if U[i] >= 0: rest[U[i]] = max(rest[U[i]], rest[i] + d[i] - d[U[i]])
    d -= d[next(i for i in range(n0) if p[i][1] < 168)]; when = np.clip(d / (d + rest + 1e-6), 0, 1); say('grown', n - n0, 'ends', ends[n0:].sum(), 'longest way', d.max())
    # ------------------------------------------------ the scanned part as a net
    Gs = ndimage.gaussian_filter(a, .5); v, t = G.net(Gs); me = bpy.data.meshes.new('a'); me.from_pydata(v.tolist(), [], t.tolist()); ob = bpy.data.objects.new('a', me); bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, BIG / len(t)); me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); v = np.array([x.co for x in me.vertices]); t = np.array([x.vertices for x in me.loop_triangles]); nn = G.slope(Gs, v); i = cKDTree(p).query(v)[1]
    c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); turn = (c * nn[t].mean(1)).sum(1) < 0; t[turn] = t[turn][:, ::-1]; shut = ~((v[t][:, :, 1] > p[0][1] - 1).all(1)); t = t[shut]
    # The air is where the nearest middle is, smoothly.
    dd, j = cKDTree(p).query(v, k=4); w = 1 / (dd + .3) ** 2; fill = (when[j] * w).sum(1) / w.sum(1)
    V, N, I, K = [v], [nn], [t], [np.stack([fill * 255, r[i] * 20, np.full(len(v), 128), np.zeros(len(v))], 1)]; count = len(v)
    # ------------------------------------------------ and what has grown as ribbons
    kids = [[] for _ in range(n)]
    for i in range(n0, n): kids[U[i]].append(i)
    for b in range(n0, n):
        u = U[b]
        if u >= n0 and max(kids[u], key=lambda j: cube[j]) == b: continue
        c = [u, b]
        while kids[c[-1]]: c.append(max(kids[c[-1]], key=lambda j: cube[j]))
        q, w = P[c], rr[c].copy(); w[0] = w[1]; w[-1] *= .6; T = unit(np.gradient(q, axis=0)) if len(c) > 2 else np.repeat(unit(q[1:] - q[:1]), 2, 0); L = len(c)
        V.append(np.repeat(q, 2, 0)); N.append(np.repeat(T, 2, 0)); K.append(np.stack([np.repeat(when[c] * 255, 2), np.repeat(w * 20, 2), np.tile([0, 255], L), np.full(2 * L, own[b])], 1)); s = count + 2 * np.arange(L - 1); I.append(np.concatenate([np.stack([s, s + 1, s + 2], 1), np.stack([s + 1, s + 3, s + 2], 1)])); count += 2 * L
    V, N, I, K = map(np.concatenate, (V, N, I, K)); say('triangles', len(I), 'corners', len(V)); V = V / 1000; low = V.min(0); big = float((V.max(0) - low).max())
    I, rows = order(I, np.concatenate([np.round((V - low) / big * 65535), np.round(N * 127), np.clip(np.round(K), 0, 255)], 1).astype(int))
    fork = next(i for i in range(n0) if len([0 for u in up if u == i]) > 1 and i > 20 and r[i] > 5)
    extra = {'top': (p[0] / 1000).round(4).tolist(), 'fork': (p[fork] / 1000).round(4).tolist(), 'ends': int(ends[n0:].sum())}
    say(extra); tight({'extra': extra, 'parts': [{'material': 'airways', 'corners': len(rows), 'faces': len(I), 'low': low.tolist(), 'size': big, 'place': Numbers(rows[:, :3], 'u2', 3), 'normal': Numbers(rows[:, 3:6], 'i1', 3), 'kind': Numbers(rows[:, 6:], 'u1', 4), 'index': Numbers(I, 'u4' if len(rows) > 65535 else 'u2', 3)}]}, os.path.join(out, 'blood_lungs.json'))
    if work != '.': np.savez(os.path.join(work, 'tree.npz'), P=P, U=U, r=rr, when=when, n0=n0)


def order(f, rows):
    """Corners in the order in which the triangles ask for them: that packs well, and the chip likes it."""
    _, first = np.unique(f.ravel(), return_index=True); ids = f.ravel()[np.sort(first)]; new = np.full(len(rows), -1); new[ids] = np.arange(len(ids)); return new[f], rows[ids]


if __name__ == '__main__':
    main(*sys.argv[1:3], sys.argv[3] if len(sys.argv) > 3 else '.')
