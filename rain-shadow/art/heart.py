# The heart in the dive, made from the scan of a real one.
#
#   python art/heart.py <folder with the scan> <folder for the game> [step of the grid, mm] [folder for work files]
#
# The scan: BodyParts3D, (c) The Database Center for Life Science, CC Attribution 4.0 International,
# https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html. Unpack partof_BP3D_4.0_obj_99.zip into <scan>/bp3d and put
# partof_element_parts.txt beside it. It has the hollow insides of the chambers, the walls of the two auricles, the large
# vessels piece by piece and the coronary arteries, but no outer wall of the two chambers and no fat. What is done here:
#   1. Every piece becomes a distance field on one grid. The chambers get their wall: as thick as it must be for the arteries
#      to lie on it, because in a heart they do.
#   2. Everything is joined softly into one closed skin, with fat in the grooves along the large arteries.
#   3. The arteries are one tree from the aorta to the last end. Where the scan stops, finer branches grow on over the skin.
#   4. The beat: where every corner is when the chambers are drawn together.

import os, re, sys, time
import numpy as np
import bpy, mathutils
from mathutils.bvhtree import BVHTree
from scipy import ndimage
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from heart_kit import *
from heart_tree import Tree
from tight import Numbers, tight

T0 = time.time()
say = lambda *a: print(f'{time.time() - T0:6.1f} s', *a, flush=True)
unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)
soft = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

ROOMS = dict(lv='FJ2422', rv='FJ2423', ra='FJ2424', la='FJ2425', raw='FJ2439', law='FJ2438')
PIPES = dict(asc='FJ3413', arch='FJ3411', desc='FJ1931', bct='FJ3417', rcc='FJ3564', rsa='FJ3579', lcc='FJ3483', lsa='FJ3479', pt='FJ2966', lpa='FJ2924', rpa='FJ3019',
             svc='FJ3645', lbv='FJ3482', rbv='FJ3583', ivc='FJ3441', lspv='FJ2933', lspv2='FJ2925', lipv='FJ2955', lipv2='FJ2950', rspv='FJ3020', ripv='FJ3040')
LEFT = 'FJ2737'; RIGHT = 'FJ2723'        # the two arteries that leave the aorta
ARTERIES = [f'FJ{i}' for i in [*range(2631, 2655), 2667, 2668, *range(2670, 2678), *range(2692, 2701), *range(2714, 2723)]]

TIES = {'FJ2650': 'FJ2649', 'FJ2651': 'FJ2649', 'FJ2652': 'FJ2651', 'FJ2653': 'FJ2651', 'FJ2654': 'FJ2653'}

VEINS = ['FJ2656', 'FJ2703', 'FJ2724', 'FJ2727', 'FJ2728', 'FJ2729']


def load(scan, work, h):
    G = Grid((-80, -104, -72), (74, 124, 60), h); f = os.path.join(work, f'rooms_{h:g}.npz')
    R = lambda e: read(os.path.join(scan, 'bp3d/partof_BP3D_4.0_obj_99', e + '.obj'))
    if os.path.exists(f): F = dict(np.load(f))
    else: F = {k: G.solid(*R(e)) for k, e in {**ROOMS, **PIPES}.items()}; np.savez(f, **F)
    say('fields', G.n); return G, F, R


def wall(G, F, tree):
    """The two chambers with their muscle: the hollows grown outward until the arteries lie on the skin."""
    a = join(F['lv'] - 9, F['rv'] - 4, 9.); x, y, z = tree.p.T
    on = ~((y > 25) & (G.at(a, tree.p) > 9)) & (np.abs(G.at(a, tree.p)) < 9); p = tree.p[on]; w = -G.at(a, p)
    # one spot every 3 mm is enough
    _, one = np.unique((p / 3).round().astype(int), axis=0, return_index=True); p, w = p[one], w[one]
    fit = RBFInterpolator(p, w, kernel='linear', smoothing=6, degree=0); far = cKDTree(p); C = Grid(G.low, G.low + (G.n - 1) * G.h, 4.)
    q = np.stack(np.meshgrid(*C.ax, indexing='ij'), -1).reshape(-1, 3); c = fit(q) * soft(40, 14, far.query(q)[0]); c = np.clip(c, -7, 7).reshape(C.n).astype(np.float32)
    c = ndimage.map_coordinates(c, np.meshgrid(*[(G.ax[i] - C.low[i]) / C.h for i in range(3)], indexing='ij', sparse=False), order=1)
    say('the wall is', w.min().round(1), 'to', w.max().round(1), 'mm off the first guess, mean', np.abs(w).mean().round(2)); return ndimage.gaussian_filter(a + c, 1.5 / G.h)


def mend(G, a, axis, lo, hi, box):
    """Between two cuts the field just runs from one to the other, so a seam between two pieces is gone. Only in the box (x, y, z from, to)."""
    i, j = [int(round((v - G.low[axis]) / G.h)) for v in (lo, hi)]; A, B = np.take(a, [i], axis), np.take(a, [j], axis); k = [slice(None)] * 3; k[axis] = slice(i, j + 1); t = np.linspace(0, 1, j - i + 1).reshape([-1 if n == axis else 1 for n in range(3)])
    m = np.ones([1] * 3)
    for n, x in enumerate(G.xyz()):
        if n != axis: m = m * soft(box[n][0] - 3, box[n][0], x) * soft(box[n][1] + 3, box[n][1], x)
    t = t * t * (3 - 2 * t); a[tuple(k)] = a[tuple(k)] * (1 - m) + (A * (1 - t) + B * t) * m


def sacs(G, a, along, size, high, rub, much):
    """The wrinkled edge of an auricle: small sacs side by side along one direction, with sharp folds between them. Most where it is thin, at its rim."""
    thin = ndimage.gaussian_filter((a < 0).astype(np.float32), 4 / G.h)
    b = np.abs(a) < 4; p = G.low + np.argwhere(b) * G.h; s = p @ unit(np.array(along, float)) / size + rub[b] * 1.3 + np.sin(p[:, 0] * .21 + p[:, 1] * .13) * .4; rim = .22 + .78 * soft(.47, .3, thin[b]); f = s - np.floor(s); round_ = np.sqrt(np.maximum(1 - (2 * f - 1) ** 2, 0)); tall = .35 + 1. * np.abs(np.sin(np.floor(s) * 2.4))
    a[b] -= (high * much(p) * rim * tall * (round_ - .62)).astype(np.float32)


def veins_on(G, a, tree, R):
    """The veins of the heart muscle, soft ridges in the skin. The large one beside the front artery is not in the scan: it runs along it."""
    w = next(w for w in tree.ways() if sum(tree.part[i] == 'FJ2631' for i in w) > 20); w = w[[tree.part[i] == 'FJ2631' for i in w]]; p = tree.lay(G, a, tree.p[w]); p = p[p[:, 1] < 20]
    t = unit(np.gradient(ndimage.gaussian_filter1d(p, 3, axis=0), axis=0)); side = np.cross(G.slope(a, p), t); side *= np.sign(side[:, :1].mean()); k = np.linspace(0, 1, len(p)); p = ndimage.gaussian_filter1d(p + side * (3.3 + .7 * np.sin(k * 17))[:, None], 1.5, axis=0)
    lay = lambda q: tree.lay(G, a, q); out = G.tube(lay(p), 1.6 - .8 * k, 3)
    for e in VEINS:
        q, r, L, m = line(*R(e), 1.2); q = np.where((G.at(a, q) < -3.5)[:, None], q, lay(q))
        for i, j in L: out = np.minimum(out, G.tube(q[[i, j]], np.minimum(r[[i, j]], 1.1), 3))
    return join(a, out + .1, 1.3)


def skin(G, F, tree, R):
    X, Y, Z = G.xyz(); blur = lambda a, mm: ndimage.gaussian_filter(a, mm / G.h)
    V = wall(G, F, tree); rub, lump = G.noise(13, 1), G.noise(6, 2)
    trunk = tree.p[np.array([q == RIGHT for q in tree.part])]; edge = cKDTree(trunk)
    ra = blur(np.minimum(F['ra'] - 1, F['raw']), 1.3); la = blur(np.minimum(F['la'] - 1.5, F['law']), 1.1)
    sacs(G, ra, (-.34, -.93, .1), 5.6, 2., rub, lambda p: soft(26, 4, edge.query(p)[0]) * soft(-34, -24, p[:, 1]) * .9 + .1 * soft(40, 20, p[:, 1]))
    sacs(G, la, (.52, -.66, .54), 6.4, 3., rub, lambda p: soft(13, 20, p[:, 0]) * soft(-20, -10, p[:, 2]))
    la = blur(la, .7); veins = join(join(F['svc'] - .6, F['lbv'], 3), F['rbv'], 3); ra = join(ra, veins, 5); mend(G, ra, 1, 42, 58, ((-60, -14), None, (-30, 20)))
    big = join(F['asc'], F['arch'], 4); mend(G, big, 1, 47, 61, ((-40, 13), None, (-22, 30))); big = np.minimum(big, F['desc']); far = blur(big, 2.6); m = soft(-20, -32, Z) * soft(40, 50, Y); big = big * (1 - m) + (far + .5) * m
    for k in ('bct', 'rcc', 'rsa', 'lcc', 'lsa'): big = join(big, F[k] - .5, 3)
    lung = join(join(F['pt'] - .6, F['lpa'], 5), F['rpa'], 5); back = F['lspv']
    for k in ('lspv2', 'lipv', 'lipv2', 'rspv', 'ripv'): back = join(back, F[k], 2)
    big, lung, ra = blur(big, 1.2), blur(lung, 1.2), blur(ra, .5); low = blur(F['ivc'] - .5, 1.)
    # far out they get thinner and end in nothing
    up = np.maximum(Y - 96, 0) ** 1.5 * .03 + np.maximum(np.abs(X) - 44, 0) * .3 * soft(80, 100, Y); down = np.maximum(-50 - Y, 0) ** 1.5 * .012
    big = big + up + down; low = low + down; ra = ra + up
    parts = dict(V=V, ra=ra, la=la, big=big, lung=lung, back=back, low=low)
    a = join(V, la, 3); a = join(a, ra, 3); a = join(a, back, 4); a = join(a, low, 5); a = join(a, lung, 3); a = join(a, big, 2)
    for q, r in (((-8, 31, 14), 7), ((2, 30, 20), 5), ((19, 31, 14), 6)): a = join(a, np.sqrt((X - q[0]) ** 2 + (Y - q[1]) ** 2 + (Z - q[2]) ** 2) - r, 5)     # fat where the large vessels come out
    # fat: two soft lips along the large arteries, full in the grooves, in lumps
    b = np.abs(a) < 5; p = G.low + np.argwhere(b) * G.h; tree.thick(2.1, .3); main = tree.r > .72; d = cKDTree(tree.p[main]).query(p, distance_upper_bound=16)[0]; d = np.minimum(d, 16.)
    fat = np.exp(-(d / 7.) ** 2) * np.clip(.8 + .7 * rub[b], 0, 1.2); skin_ = soft(-1.5, 1.5, np.minimum.reduce([big[b], lung[b]]) - a[b] - 1) * soft(-1, 2, ra[b] - a[b] - .3 + 1.5); fat = fat * skin_ * (1 - .9 * soft(1.5, -.5, la[b] - a[b]) * soft(14, 20, p[:, 0]))
    c, t = G.cells(3.3, 7); e = t.query(p, k=2)[0]; lobe = np.clip((e[:, 1] - e[:, 0]) / 2.2, 0, 1); lobe = lobe * (2 - lobe)
    lips = np.exp(1 - (d / 3.8) ** 2) * (d / 3.8) ** 2
    bump = np.zeros_like(a); bump[b] = (fat * (1.25 * lips + 1.1 * (lobe - .5) * soft(1.2, 3, d) + .35) + .45 * rub[b] * soft(0, 2, np.minimum(big[b], lung[b]) - a[b]) + .18 * lump[b]).astype(np.float32); a = a - blur(bump, .55); a = veins_on(G, a, tree, R)
    parts['fat'] = np.zeros_like(a); parts['fat'][b] = fat; parts['fat'] = ndimage.gaussian_filter(parts['fat'], .7)
    for i in range(3):            # closed where the grid ends
        e = [slice(None)] * 3
        for j in (0, -1): e[i] = j; a[tuple(e)] = np.maximum(a[tuple(e)], G.h * .5)
    return a, parts


def pipes(G, a, tree):
    """Every way of the tree as a half pipe that lies in the skin. Gives corners, normals, triangles, how far along, and its middle and thickness."""
    V, N, K, T, n = [], [], [], [], 0; far = tree.far(); far /= far.max(); calm = ndimage.gaussian_filter(a, 1.6 / G.h); drawn = tree.p.copy()
    for w in sorted(tree.ways(), key=lambda w: w[min(1, len(w) - 1)]):
        p, r, x = tree.p[w], tree.r[w].copy(), far[w]
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        if len(p) < 3 or s[-1] < r[0] + 2.5: continue
        if w[0]: r[0] = r[1]; p = p + np.exp(-s / 3.)[:, None] * (drawn[w[0]] - p[0])        # starts where the other one was drawn
        most = r.max(); many = 7 if most > 1. else 5 if most > .55 else 3; gap = 1.25 if most > .55 else 1.7
        k = max(3, int(round(s[-1] / gap)) + 1); u = np.linspace(0, s[-1], k); q = np.stack([np.interp(u, s, p[:, i]) for i in range(3)], 1); rr = np.interp(u, s, r); xx = np.interp(u, s, x)
        q[1:-1] = q[1:-1] * .5 + (q[:-2] + q[2:]) * .25; ground = calm if most > .6 else a; under = soft(-1.2, -3, G.at(a, q))[:, None]; q = tree.lay(G, ground, q) * (1 - under) + q * under       # what runs deep under fat stays there
        for _ in range(3 if most > .6 else 1): q[1:-1] = q[1:-1] * .4 + (q[:-2] + q[2:]) * .3
        up = G.slope(ground, q); t = unit(np.gradient(q, axis=0)); side = unit(np.cross(t, up)); up = np.cross(side, t); rr = rr * np.minimum(1, ((s[-1] - u) / np.maximum(rr * 5, 1.5)) ** .6 + .02)
        rr = rr * (1 if not w[0] else .7 + .3 * soft(0, 2.4, u / r[0]))
        for _ in range(2):       # never under a lump of fat, not even between two spots
            lift = np.maximum(0, -G.at(a, q) - .25 * rr); lift[1:] = np.maximum(lift[1:], (-G.at(a, (q[1:] + q[:-1]) / 2) - .25 * rr[1:]) * 1.); lift = np.maximum(lift, ndimage.gaussian_filter1d(lift, .8)); q = q + up * lift[:, None] * (1 - under)
        if w[0]: q[0] = drawn[w[0]] - up[0] * r[0] * .2
        drawn[w[1:]] = np.stack([np.interp(s, u, q[:, i]) for i in range(3)], 1)[1:]
        c = np.linspace(-1.95, 1.95, many); ring = np.cos(c)[None, :, None] * up[:, None] + np.sin(c)[None, :, None] * side[:, None]
        V.append((q[:, None] - up[:, None] * rr[:, None, None] * .1 + ring * rr[:, None, None]).reshape(-1, 3)); N.append(ring.reshape(-1, 3)); K.append(np.repeat(xx, many))
        i, j = np.meshgrid(np.arange(k - 1), np.arange(many - 1), indexing='ij'); i = (n + i * many + j).ravel(); T += [np.stack([i, i + 1, i + many + 1], 1), np.stack([i, i + many + 1, i + many], 1)]; n += k * many
    return np.concatenate(V), np.concatenate(N), np.concatenate(T), np.concatenate(K)


HILUM, FADE = np.array([8., 42, -18]), (34, 84)       # where the vessels of the lungs come from, and from where to where they fade


def lungs(G, a, R, scan):
    """The large vessels into the lungs go on and branch, thinner and thinner, and fade. Whole pipes."""
    names = sorted({l.split('\t')[2].strip() for l in open(os.path.join(scan, 'partof_element_parts.txt')) if l.split('\t')[1] == 'pulmonary arterial tree'} - {l.split('\t')[2].strip() for l in open(os.path.join(scan, 'partof_element_parts.txt')) if re.search(r'lingular|(left|right) anterior segmental|(medial|lateral) segmental|pulmonary trunk', l.split('\t')[1]) and 'pulmonary arterial' not in l}); t = Tree({e: R(e) for e in names}, {'FJ2924': (14, 44, 2), 'FJ3019': (14, 46, -10)}, step=2.5, short=14); t.smooth(4); t.r = np.minimum(t.r, 4.5); ok = np.linalg.norm(t.p - HILUM, axis=1) < FADE[1]; ok &= t.p[:, 2] < 6; inside = (G.at(a, t.p) < -1) & (np.abs(t.p - np.clip(t.p, G.low, G.low + (G.n - 1) * G.h)).max(1) < 1e-6)
    for i, u in enumerate(t.up): ok[i] &= u < 0 or ok[u]
    t.keep(ok); inside = inside[ok]; V, N, K, T, n = [], [], [], [], 0
    for w in t.ways():
        b = np.flatnonzero(~inside[w])
        if not len(b): continue
        w = w[max(0, b[0] - 2):]; p, r = t.p[w], t.r[w].copy(); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        if s[-1] < 20: continue
        r[0] = r[1]; many = 8 if r.max() > 2 else 5; k = max(3, int(s[-1] / (3 if many > 5 else 5)) + 1); u = np.linspace(0, s[-1], k); q = np.stack([np.interp(u, s, p[:, i]) for i in range(3)], 1); rr = np.interp(u, s, r) * np.minimum(1, (s[-1] - u) / 16 + .25)
        g = unit(np.gradient(q, axis=0)); a = unit(np.cross(g, [0, 0, 1.]) + 1e-6); b = np.cross(g, a); c = np.arange(many) * 2 * np.pi / many; ring = np.cos(c)[None, :, None] * a[:, None] + np.sin(c)[None, :, None] * b[:, None]
        V.append((q[:, None] + ring * rr[:, None, None]).reshape(-1, 3)); N.append(ring.reshape(-1, 3)); K.append(np.repeat(np.maximum(soft(*FADE, np.linalg.norm(q - HILUM, axis=1)), soft(20, 2, s[-1] - u)), many))
        i, j = np.meshgrid(np.arange(k - 1), np.arange(many), indexing='ij'); i, j = i.ravel(), j.ravel(); x = n + i * many; y = (j + 1) % many; T += [np.stack([x + j, x + y, x + y + many], 1), np.stack([x + j, x + y + many, x + j + many], 1)]; n += k * many
    return np.concatenate(V), np.concatenate(N), np.concatenate(T), np.concatenate(K)


def fewer(v, f, want, weight):
    """Fewer triangles, more of them where it can be seen from the front: first all alike, then only there where it cannot."""
    v, f = few(v, f, want * 1.7); return few(v, f, want, weight(v))


def few(v, f, want, weight=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); m = bpy.data.meshes.new('m'); m.vertices.add(len(v)); m.vertices.foreach_set('co', v.ravel()); m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.ravel()); m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(0, f.size, 3)); m.update()
    o = bpy.data.objects.new('m', m); bpy.context.scene.collection.objects.link(o); g = o.vertex_groups.new(name='w')
    for lv in range(11 if weight is not None else 0):
        i = np.flatnonzero((weight * 10).round().astype(int) == lv)
        if len(i): g.add(i.tolist(), lv / 10, 'REPLACE')
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = want / len(f)
    if weight is not None: d.vertex_group = 'w'; d.invert_vertex_group = True; d.vertex_group_factor = 1.
    d.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; e.calc_loop_triangles(); V = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', V); F = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', F); return V.reshape(-1, 3).astype(float), F.reshape(-1, 3)


def hidden(p, n, v, f, rays=40, reach=45.):
    """How much of the sky a spot can see, 1 is all of it."""
    b = BVHTree.FromPolygons(v.tolist(), f.tolist()); rnd = np.random.default_rng(1); u = rnd.random((rays, 2)); z = np.sqrt(u[:, 0]); s = np.sqrt(1 - z * z); D = np.stack([s * np.cos(u[:, 1] * 6.2832), s * np.sin(u[:, 1] * 6.2832), z], 1); out = np.zeros(len(p))
    a = unit(np.cross(n, np.where(np.abs(n[:, :1]) < .7, [[1., 0, 0]], [[0, 1., 0]]))); c = np.cross(n, a); q = p + n * .6
    for d in D:
        w = a * d[0] + c * d[1] + n * d[2]
        for i in range(len(p)):
            h = b.ray_cast(q[i], w[i], reach)[3]; out[i] += 1 if h is None else min(1, h / reach) ** 1.2
    return out / rays


TIP, BASE = np.array([52., -46, 26]), np.array([2., 22, -6])      # the axis of the left chamber: its point, and the ring of the valves


def beat(p):
    """Where a spot is when the chambers are drawn together. One soft bend of all space, so nothing can tear."""
    axis = BASE - TIP; long = np.linalg.norm(axis); e = axis / long; d = p - TIP; s = d @ e / long; side = d - np.outer(d @ e, e)
    low = soft(-.1, .18, s); top = soft(1.0, 1.75, s); room = soft(1.25, .8, s)                    # how much of a chamber it is here
    wide = np.linalg.norm(side, axis=1); near = soft(84, 50, wide)                              # far from the chambers nothing moves
    side = side * (1 - .102 * near * room * (.55 + .45 * low))[:, None]
    turn = near * (np.radians(6.5) * soft(.85, 0, s) - np.radians(3.5) * soft(.2, .95, s) * (1 - top)); c, n = np.cos(turn)[:, None], np.sin(turn)[:, None]; side = side * c + np.cross(e, side) * n
    down = 9.5 * soft(96, 56, wide) * soft(0.05, 1.05, s) * (1 - soft(1.1, 2.3, s))                                   # the base comes down to the point, high up the vessels are held
    return TIP + np.outer(s * long - down, e) + side


SHEET = (-62., -58., 128.)        # left, low and side of the square that the relief covers, mm


def streaks(a, way, far):
    """Smears a picture along a direction, so that grains become fibers."""
    y, x = np.mgrid[:a.shape[0], :a.shape[1]].astype(np.float32); out = a.copy(); m = 1
    for sign in (1, -1):
        p = np.stack([y, x])
        for _ in range(far):
            w = np.stack([ndimage.map_coordinates(way[..., k], p, order=1, mode='nearest') for k in (1, 0)]); p = p + w * sign; out += ndimage.map_coordinates(a, p, order=1, mode='mirror')
    return out / (2 * far + 1)


def relief(G, a, parts, tree, P, N, I, v, f, out, work, side=1024):
    """What is too fine for the net, seen from the front, in one square picture: fibers of the muscle, lumps of fat, the last small vessels.
    Red and green: add (value - .5) * 2 to x and y of the normal. Blue: how much of a spot is one of those last small vessels."""
    fine = BVHTree.FromPolygons(v.tolist(), f.tolist()); rough = BVHTree.FromPolygons(P.tolist(), I.tolist()); mm = SHEET[2] / side
    ix, iy = np.meshgrid(np.arange(side), np.arange(side)); x, y = SHEET[0] + (ix + .5) * mm, SHEET[1] + SHEET[2] - (iy + .5) * mm; n = side * side; hit = np.full(n, np.nan); gap = np.zeros(n); base = np.zeros((n, 3)); part = np.zeros(n, int); down = mathutils.Vector((0, 0, -1))
    for i, (qx, qy) in enumerate(zip(x.ravel().tolist(), y.ravel().tolist())):
        h = fine.ray_cast((qx, qy, 90.), down)
        if h[0] is None: continue
        hit[i] = h[0][2]; k = rough.ray_cast((qx, qy, 90.), down)
        if k[0] is None: continue
        gap[i] = abs(k[0][2] - h[0][2]); t = I[k[2]]; A, B, C = P[t]; q = np.array(k[0]); d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); s = ((q[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (q[1] - A[1])) / d; r = ((B[0] - A[0]) * (q[1] - A[1]) - (q[0] - A[0]) * (B[1] - A[1])) / d
        base[i] = N[t[0]] * (1 - s - r) + N[t[1]] * s + N[t[2]] * r; part[i] = t[0]
    say('looked from the front'); ok = np.isfinite(hit); p = np.stack([x.ravel()[ok], y.ravel()[ok], hit[ok]], 1); nn = G.slope(a, p); near = {k: G.at(b, p) for k, b in parts.items()}; vessel, _, ear = kinds(near, p)
    full = lambda u, w=0.: (lambda o: (o.__setitem__(ok, u), o.reshape(side, side, *u.shape[1:]))[1])(np.full((n, *u.shape[1:]), w, float))
    # fibers run around the chambers and down to the point
    e = unit(BASE - TIP); round_ = unit(np.cross(nn, e)); up = unit(np.cross(round_, nn)); way = round_ * .78 - up * .62; way = np.where(ear[:, None] > .5, unit(np.cross(nn, [-.34, -.93, .1])), way); way = np.where(vessel[:, None] > .5, unit(np.cross(nn, [.15, 1., 0])), way)
    way = full(way[:, :2]); rnd = np.random.default_rng(11); g = lambda s: (lambda z: z / z.std())(ndimage.gaussian_filter(rnd.normal(0, 1, (side, side)), s))
    fib = streaks(g(.8), way, 14); fib /= fib.std(); thick = streaks(g(2.2), way, 26); thick /= thick.std(); dents = g(5); dents2 = g(14)
    fat = full(np.clip(near['fat'], 0, 1)) * (1 - full(vessel)); q = np.stack([x, y], -1)
    def domes(size, seed):
        c = np.random.default_rng(seed).uniform(0, SHEET[2], (int((SHEET[2] / size) ** 2 * 1.25), 3)); c[:, :2] += SHEET[:2]; z = np.nan_to_num(full(p[:, 2])); c[:, 2] = z[np.clip(((SHEET[1] + SHEET[2] - c[:, 1]) / mm).astype(int), 0, side - 1), np.clip(((c[:, 0] - SHEET[0]) / mm).astype(int), 0, side - 1)]
        d = cKDTree(c).query(np.concatenate([q, z[..., None]], -1).reshape(-1, 3), k=2)[0]; o = np.clip((d[:, 1] - d[:, 0]) / size / .9, 0, 1).reshape(side, side); return o * (2 - o)
    muscle = (1 - full(vessel)) * (1 - fat * .85)
    high = muscle * (.016 * fib + .045 * thick + .03 * dents) + fat * (.26 * domes(2.1, 3) + .1 * domes(1.1, 4) + .03 * dents) + full(vessel) * (.012 * thick + .006 * fib + .03 * dents2)
    # the last small vessels
    front = np.flatnonzero((vessel < .3) & (nn[:, 2] > .25)); seeds = p[rnd.permutation(front)[:60000]]; keep = np.ones(len(seeds), bool); tr = cKDTree(seeds)
    for j in range(len(seeds)):
        if keep[j]: keep[tr.query_ball_point(seeds[j], 1.7)] = False; keep[j] = True
    old = len(tree.p); tree.grow(G, a, seeds[keep], seed=8, step=.5, reach=9., near=.85, apart=1.6, crumb=1.5); i = np.flatnonzero(~tree.scan); b = tree.p[tree.up[i]]; new = np.concatenate([b + (tree.p[i] - b) * k for k in (.25, .5, .75, 1)]); say('last vessels', len(new))
    d = cKDTree(new).query(p, distance_upper_bound=1.)[0]; line_ = full(np.exp(-(np.minimum(d, 1.) / .13) ** 2)); high = high + .07 * ndimage.gaussian_filter(line_, .7)
    gy, gx = np.gradient(ndimage.gaussian_filter(high, .55), mm); slope = np.stack([-gx, gy], -1).reshape(-1, 2)[ok] * np.clip(nn[:, 2:3], .25, 1)
    want = unit(nn + np.c_[slope, np.zeros(len(nn))]); have = unit(base[ok]); dxy = want[:, :2] / np.maximum(want[:, 2:3], .3) - have[:, :2] / np.maximum(have[:, 2:3], .3)
    pipe = (part[ok] >= np.load(work + '/last.npz')['many']); dxy[pipe] = slope[pipe] * .4
    d = np.linalg.norm(dxy, axis=1, keepdims=True); dxy = dxy * np.tanh(d / .55) * .55 / (d + 1e-6) * soft(1.6, .5, gap[ok])[:, None]; lim = full(dxy); m = ndimage.gaussian_filter(full(np.ones(len(nn))), 1.5)[..., None]; fade = np.minimum(1, np.minimum.reduce([ix, iy, side - 1 - ix, side - 1 - iy]) / 20.)[..., None]; lim = lim * np.clip(m * 2 - 1, 0, 1) * fade
    full_pipe = full(pipe.astype(float)); img = np.concatenate([lim * .5 + .5, (ndimage.gaussian_filter(line_, .5) * (1 - full_pipe) * fade[..., 0])[..., None]], -1); save_sheet(img, out)


def save_sheet(img, out, quality=84):
    from PIL import Image
    f = os.path.join(out, 'heart_relief.webp'); Image.fromarray(np.clip(img * 255 + .5, 0, 255).astype(np.uint8)).save(f, quality=quality, method=6, use_sharp_yuv=True); b = np.asarray(Image.open(f).convert('RGB')) / 255.
    say('relief', os.path.getsize(f) // 1024, 'kB, off by', np.abs(b - img).mean((0, 1)).round(4), 'of', img.std((0, 1)).round(4))


def save(out, P, N, K, I, S, extra):
    first = np.unique(I.ravel(), return_index=True)[1]; order = I.ravel()[np.sort(first)]; new = np.full(len(P), -1); new[order] = np.arange(len(order)); P, N, K, S, I = P[order] / 1000, N[order], K[order], S[order] / 1000, new[I]
    lo = np.minimum(P.min(0), S.min(0)); size = float((np.maximum(P.max(0), S.max(0)) - lo).max()); pack = lambda a: Numbers(np.round((a - lo) / size * 65535), 'u2', 3)
    tight({'extra': {'origin': ORIGIN.tolist(), 'sheet': [x / 1000 for x in SHEET], **extra}, 'parts': [{'material': 'heart', 'corners': len(P), 'faces': len(I), 'low': lo.tolist(), 'size': size, 'place': pack(P), 'squeezed': pack(S),
           'normal': Numbers(np.round(np.clip(N, -1, 1) * 127).astype(np.int8), 'i1', 4), 'kind': Numbers(np.round(np.clip(K, 0, 255)), 'u1', 4), 'index': Numbers(I.ravel(), 'u4' if len(P) > 65535 else 'u2', 3)}]}, os.path.join(out, 'heart.json'))
    say(len(I), 'triangles', len(P), 'corners')


def kinds(near, p):
    """How much of a spot is a large vessel, how far that is on its way out, and how much of a spot is an auricle."""
    room = np.minimum.reduce([near['V'], near['ra'], near['la']]); pipe = np.minimum.reduce([near[k] for k in ('big', 'lung', 'back', 'low')]); vessel = np.maximum(soft(3, -1.5, pipe - room), soft(38, 52, p[:, 1]))
    side = soft(1, -1, np.minimum(near['lung'], near['back']) - np.minimum(near['big'], near['ra'])) * np.maximum(soft(*FADE, np.linalg.norm(p - HILUM, axis=1)), soft(44, 59, np.abs(p[:, 0]))); out = np.maximum.reduce([soft(76, 116, p[:, 1]), soft(-42, -92, p[:, 1]), side])
    return vessel, out * vessel, soft(3, -3, np.minimum(near['ra'], near['la']) - near['V']) * (1 - vessel)


def main(scan, out, h, work):
    G, F, R = load(scan, work, h)
    t = Tree({e: R(e) for e in [LEFT, RIGHT, *ARTERIES]}, {LEFT: (3, 32, -4), RIGHT: (0, 33, 2)}, TIES)
    a, parts = skin(G, F, t, R); v, f = G.net(a); n = G.slope(a, v); say('skin', len(f)); near = {k: G.at(b, v) for k, b in parts.items()}; vessel = kinds(near, v)[0]
    # more branches, many where you look, few behind: first a few long ones, then fine ones between them
    rnd = np.random.default_rng(5); i = rnd.permutation(np.flatnonzero(vessel < .2)); q = v[i]; front = soft(-.35, .25, n[i, 2]); tr = cKDTree(q); deep = (G.at(a, t.p) < -3)[:, None]; t.p = np.where(deep, t.p, t.lay(G, a, t.p)); t.smooth(1)
    for gap, apart in ((15 - 5 * front, 9.), (8. - 4.7 * front + 1.8 * (near['V'][i] > 2), 4.)):
        ok = np.ones(len(q), bool)
        for j in range(len(q)):
            if ok[j]: ok[tr.query_ball_point(q[j], gap[j])] = False; ok[j] = True
        t.grow(G, a, q[ok], apart=apart, near=gap.min() * .62)
    t.thick(2.1, .27); say('tree', len(t.p), 'spots', len(t.ways()), 'ways')
    pv, pn, pf, px = pipes(G, a, t); lv, ln, lf, lx = lungs(G, a, R, scan); say('pipes', len(pf), 'lungs', len(lf))
    V, I = fewer(v, f, 59800 - len(pf) - len(lf), lambda v: .5 + .5 * soft(-.3, .2, G.slope(a, v)[:, 2])); N = G.slope(a, V); say('fewer', len(I))
    near = {k: G.at(b, V) for k, b in parts.items()}; vessel, gone, ear = kinds(near, V); dark = hidden(V, N, V, I); say('light')
    c = cKDTree(V).query(pv)[1]; one = lambda x: np.full(len(x), 1.)
    K = np.concatenate([np.stack([gone * 255, vessel * 128, 128 * vessel + (1 - vessel) * ear * 255, dark * 255], 1), np.stack([px * 255, one(pv) * 255, 128 * vessel[c] + (1 - vessel[c]) * ear[c] * 255, (dark[c] * .6 + .4) * 255 * dark[c] ** .3], 1), np.stack([lx * 255, one(lv) * 128, one(lv) * 128, one(lv) * 150], 1)])
    K[:len(V), 0] = np.where(vessel > .3, K[:len(V), 0], px[cKDTree(pv).query(V)[1]] * 255)        # muscle: as far along as the artery next to it
    fat = np.r_[np.clip(near['fat'], 0, 1) * (1 - vessel), np.zeros(len(pv) + len(lv))]; P, N = np.concatenate([V, pv, lv]), np.concatenate([N, pn, ln]); I = np.concatenate([I, pf + len(V), lf + len(V) + len(pv)])
    S = beat(P)
    save(out, P, np.c_[N, fat], K, I, S, {'lungs': int(len(I) - len(lf)) * 3, 'ears': [-.012, .012, -.005]}); np.savez(work + '/last.npz', P=P, N=N, K=K, I=I, S=S, fat=fat, many=len(V), pipes=len(pv))
    relief(G, a, parts, t, P, N, I, v, f, out, work); say('relief')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else .8, sys.argv[4] if len(sys.argv) > 4 else sys.argv[2])
