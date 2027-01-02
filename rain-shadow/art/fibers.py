# The nerve fibers of the brain for the last dive (public/real/fibers.json), grown through the brain of a real body.
#
#   BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution 4.0 International.
#   https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html, the "part of" tree, version 4.0:
#   partof_BP3D_4.0_obj_99.zip unpacked into <scan>/bp3d/, and partof_element_parts.txt beside it.
#
#   python art/fibers.py <scan> public/real <scratch>     needs numpy, scipy and pyamg, two minutes. <scratch> keeps finished bundles
#
# A scanner that follows fibers sees which way water moves in the white matter. Here the white matter is that of the scan, and
# what moves through it is worked out: for every bundle something flows in at the crowns of some folds and out at others, or at the
# stem, evenly everywhere, and can't leave the white matter on the way. Threads are the lines of that flow. So they fan out,
# run together in the narrow places and go round the chambers, without anybody having drawn them.
#
# The file: { extra: { threads, points, long, steps, bundles }, low, size, place, late, kind }
#   place   Uint16 x 3 for every point, `points` of them for each thread, / extra.steps * size + low. Ten centimeters are 1. x to the right as
#           seen from the front (the body's left), y up, z to the front. Zero lies under the bridge between the halves, where we fly through
#   late    Uint16 for every point: how far it is to there from the lower end of the stem, along the threads, / extra.steps * extra.long
#   kind    Uint8 x 4 for every thread: which bundle (extra.bundles), where around the way through the middle it lies, how far
#           to the back, and chance. The first quarter of all threads is a fair sample of them.

import os, pickle, sys, time
import numpy as np
from scipy import ndimage as ni, sparse as sp
from scipy.spatial import cKDTree
import pyamg
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tight import Numbers, tight

SCAN, OUT, KEEP = sys.argv[1:4]
POINTS = 16
LOW = np.array([-75., -172., 1460.]); STEP = 1.5; CELLS = np.array([101, 125, 116])       # the box of the brain in the scan, millimeters
MID = np.array([-1., -80., 1566.])                                                       # between the halves, under the bridge
LONG = 300.                                                                              # mm
STEPS = 8191                                                                             # so finely is everything written down: a fiftieth of a millimeter
rng = np.random.default_rng(4)
start = time.time()
say = lambda *a: print(f'{time.time() - start:6.1f} s', *a, flush=True)

# ---- the scan as little cubes

files = {}
for l in open(os.path.join(SCAN, 'partof_element_parts.txt')):
    _, n, e = l.rstrip('\n').split('\t')[:3]; files.setdefault(n, set()).add(e)


def net(e):
    v, f = [], []
    for l in open(os.path.join(SCAN, 'bp3d/partof_BP3D_4.0_obj_99', e + '.obj')):
        if l[:2] == 'v ': v.append([float(x) for x in l.split()[1:4]])
        elif l[:2] == 'f ': q = [int(x.split('/')[0]) - 1 for x in l.split()[1:]]; f += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    return np.array(v), np.array(f)


def filled(*names):
    """Which cubes lie inside. Along x every wall that is passed changes between in and out."""
    out = np.zeros(CELLS, bool)
    for e in sorted({e for n in names for e in files[n]}):
        v, f = net(e); walls = np.zeros(CELLS + [1, 0, 0], np.int32); p = (v - LOW) / STEP + [0, 1.3e-4, 1.7e-4]
        for a, b, c in p[f]:
            lo, hi = np.minimum(np.minimum(a, b), c), np.maximum(np.maximum(a, b), c)
            y = np.arange(max(0, int(np.ceil(lo[1] - .5))), min(CELLS[1] - 1, int(np.floor(hi[1] - .5))) + 1); z = np.arange(max(0, int(np.ceil(lo[2] - .5))), min(CELLS[2] - 1, int(np.floor(hi[2] - .5))) + 1)
            d = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])
            if not len(y) or not len(z) or abs(d) < 1e-12: continue
            Y, Z = np.meshgrid(y + .5, z + .5, indexing='ij')
            u = ((Y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (Z - a[2])) / d; w = ((b[1] - a[1]) * (Z - a[2]) - (Y - a[1]) * (b[2] - a[2])) / d
            on = (u >= 0) & (w >= 0) & (u + w <= 1); x = np.clip(np.ceil(a[0] + u * (b[0] - a[0]) + w * (c[0] - a[0]) - .5), 0, CELLS[0]).astype(int)
            np.add.at(walls, (x[on], Y[on].astype(int), Z[on].astype(int)), 1)
        out |= np.cumsum(walls, 0)[:-1] % 2 == 1
    return out


away = lambda m: ni.distance_transform_edt(~m) * STEP                                     # mm to the nearest cube of it
closed = lambda m, r: ni.distance_transform_edt(away(m) <= r) * STEP > r                  # narrow gaps are gone
skin = lambda m: m & ~ni.binary_erosion(m)

white = filled('subcortex of left cerebral hemisphere', 'subcortex of right cerebral hemisphere')
water = filled('left lateral ventricle', 'right lateral ventricle', 'third ventricle', 'fourth ventricle')
gate = filled('left internal capsule', 'right internal capsule')                          # where everything from the stem passes
small = filled('cerebellum')
stem = filled('medulla oblongata', 'midbrain', 'pons')
X, Y, Z = np.meshgrid(*[LOW[i] + (np.arange(CELLS[i]) + .5) * STEP for i in range(3)], indexing='ij')
side = np.abs(X - MID[0]); half = {'left': X > MID[0], 'right': X <= MID[0]}
by_water, by_gate = away(water), away(gate)
core = (side < 19) & (Y > -100) & (Y < -64) & (Z > 1545) & (Z < 1568) & ~water & ~gate & ~stem & ~white   # the thalamus
# Threads end at the crowns of the folds, which is where the white matter comes near to an even skin around all of it.
crown = skin(white) & (away(~closed(white, 12)) < 5) & ~((by_water < 9) & (side < 24))
FOLDS = dict(sfg='superior frontal gyrus', mfg='middle frontal gyrus', ifg='inferior frontal gyrus', pre='precentral gyrus', post='postcentral gyrus', spl='superior parietal lobule',
             ang='angular gyrus', smg='supramarginal gyrus', occ='occipital lobe', mtg='middle temporal gyrus', itg='inferior temporal gyrus', fus='fusiform gyrus',
             par='parahippocampal gyrus', cin='cingulate gyrus'); short = list(FOLDS)
corners = [(i, net(e)[0]) for i, n in enumerate(FOLDS.values()) for s in half for e in files[f'{s} {n}']]
at = np.argwhere(crown); fold = np.full(white.shape, -1)
fold[tuple(at.T)] = np.concatenate([[i] * len(v) for i, v in corners])[cKDTree(np.concatenate([v for _, v in corners])).query(LOW + (at + .5) * STEP)[1]]
of = lambda names, only=True: crown & np.isin(fold, [short.index(n) for n in names.split()]) & only
say('the brain of the scan')

# ---- what flows, and the lines of it


def flow(inside, source, drain, hold):
    """How high it stands everywhere. `hold`: the drain takes whatever comes, otherwise every cube of it takes the same."""
    lab, k = ni.label(inside); use = np.zeros_like(inside)
    for j in range(1, k + 1):
        c = lab == j
        if c.sum() > 200 and (c & source).any() and (c & drain).any(): use |= c
    lab, k = ni.label(use); n = use.sum(); number = np.full(use.shape, -1); number[use] = np.arange(n); a, b = [], []
    for axis in range(3):
        near = np.roll(number, -1, axis); cut = [slice(None)] * 3; cut[axis] = -1; near[tuple(cut)] = -1; on = use & (near >= 0); a.append(number[on]); b.append(near[on])
    a, b = np.concatenate(a), np.concatenate(b); W = sp.csr_matrix((np.ones(len(a)), (a, b)), (n, n)); W = W + W.T
    comes, holds = np.zeros(n), np.full(n, 1e-6)
    for j in range(1, k + 1):
        s, d = source & (lab == j) & ~drain, drain & (lab == j); comes[number[s]] += 1e4 / s.sum()
        if hold: holds[number[d]] = 1e3
        else: comes[number[d]] -= 1e4 / d.sum()
    u = np.zeros(use.shape); u[use] = pyamg.ruge_stuben_solver((sp.diags(np.asarray(W.sum(1)).ravel() + holds) - W).tocsr(), max_coarse=300).solve(comes, tol=1e-7, accel='cg', maxiter=60)
    return u, use


look = lambda f, p: ni.map_coordinates(f, ((p - LOW) / STEP - .5).T, order=1, mode='nearest')


def threads(name, inside, source, drain, many, hold=True, until=None, tries=340):
    """So many lines from `source` down to `drain`, millimeter by millimeter. Lines that come to nothing are left out."""
    kept = os.path.join(KEEP, f'fibers_{name}.pkl')
    if os.path.exists(kept): return pickle.load(open(kept, 'rb'))
    u, use = flow(inside, source, drain, hold); far, near = ni.distance_transform_edt(~use, return_indices=True)
    down = np.stack(np.gradient(-ni.gaussian_filter(u[tuple(near)], 1), STEP))
    deep = ni.gaussian_filter(np.where(use, ni.distance_transform_edt(use), -far), 1) * STEP; inward = np.stack(np.gradient(deep, STEP))
    left = away(drain & use); cells = np.argwhere(source & use); p = LOW + (cells[rng.choice(len(cells), many)] + rng.random((many, 3))) * STEP
    line, on, last = [p], np.ones(many, bool), None
    unit = lambda v: v / (np.linalg.norm(v, axis=1, keepdims=True) + 1e-15)
    for _ in range(tries):
        way = unit(np.stack([look(c, p) for c in down], 1)) + np.clip(.9 - look(deep, p), 0, 2.5)[:, None] * np.stack([look(c, p) for c in inward], 1) * .9
        last = way = unit(way if last is None else .55 * way + .45 * last)
        p = np.where(on[:, None], p + way, p); on &= ~until(p) if until else look(left, p) >= 1.2; line.append(p)
        if not on.any(): break
    line = np.stack(line, 1); steps = (np.abs(np.diff(line, axis=1)).sum(2) > 1e-6).sum(1) + 1
    out = [l[:n] for l, n, bad in zip(line, steps, on) if not bad and n > 14]
    say(f'{name}: {len(out)} of {many}, {np.median([len(l) for l in out]):.0f} mm'); pickle.dump(out, open(kept, 'wb'))
    return out


def even(l, n):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(l, axis=0), axis=1))]; t = np.linspace(0, d[-1], n); return np.stack([np.interp(t, d, l[:, i]) for i in range(3)], 1)


def soft(l, mm):
    """The steps of the cubes are gone, the ends stay where they are."""
    n = max(12, int(np.linalg.norm(np.diff(l, axis=0), axis=1).sum())); l = even(l, n); straight = l[0] + (l[-1] - l[0]) * np.linspace(0, 1, n)[:, None]; d = l - straight
    return straight + ni.gaussian_filter1d(np.concatenate([-d[::-1][:-1], d, -d[::-1][1:]]), mm, axis=0)[n - 1:2 * n - 1]


def meet(a, b, hang=0):
    """Every line of `a` goes on as the line of `b` whose end lies nearest to its own and isn't taken. Between them it hangs through so much."""
    ends = np.array([l[-1] for l in b]); free = np.ones(len(b), bool); out = []
    for l in a:
        d = ((ends - l[-1]) ** 2 * [.02, 1, 1]).sum(1) + np.where(free, 0, 1e9); j = int(np.argmin(d))
        if d[j] > 60: continue
        free[j] = False; e = b[j]; gap = np.abs(l[-1, 0] - e[-1, 0]); k = np.linspace(0, 1, max(3, int(gap)))[1:-1, None]; k = k * k * (3 - 2 * k)
        link = l[-1] + (e[-1] - l[-1]) * np.c_[np.linspace(0, 1, len(k) + 2)[1:-1], k, k]; link[:, 2] -= hang * np.sin(np.linspace(0, np.pi, len(k) + 2)[1:-1]) * rng.uniform(.6, 1.3)
        out.append(np.concatenate([l, link, e[::-1]]))
    return out


bundles = {}                                                                              # name: (lines, mm from the lower end of the stem to where each begins, that place as a share of the line)
below = lambda z: lambda p: p[:, 2] < z

# The ones that rise from the stem through the gate and open like a crown.
m = (closed(white | gate | stem, 5) & ((by_gate < 6) | ((side < 20) & (Z < 1552)))) | white | gate | stem
m &= ~water & ~(white & (Z < 1549) & (Y < -40)) & ~((Z < 1549) & ~stem & ~gate & (side > 16))
bundles['crown'] = [l[::-1] for l in threads('crown', m, crown, m & (Z < 1468), 960, until=below(1466))], 0, 0
m = ((closed(white | gate | core, 4) & (by_gate < 8)) | white | gate | core) & ~water & ~stem
bundles['core'] = [l[::-1] for s, h in half.items() for l in threads('core_' + s, m & h, crown & h, core & h & (side < 12), 150)], 95, 0
# The bridge, which grows from its middle into both halves.
both = []
for s, h in half.items():
    lab, k = ni.label(white & h & (np.abs(side - 10) < .76) & ((by_water < 9) | ((by_water < 14) & (Y > -66))) & (Z > 1546) & (Y > -150) & (Y < -36), np.ones((3, 3, 3)))
    both.append(threads('bridge_' + s, white & h & (side > 9), crown & h, lab == np.argmax(np.bincount(lab.ravel())[1:]) + 1, 1100))
bundles['bridge'] = meet(*both, 4), 108, .5
# The long ones on each side.
m = closed(white, 2.5) & ~water & ~gate
for n, ok, a, b, many in (('over', True, of('mfg sfg ifg', Y < -105), of('spl ang smg'), 90), ('bow', True, of('ifg pre mfg', Z < 1590), of('mtg itg', Y > -90), 90),
                          ('low', Z < 1566, of('occ', Y > -25), of('mtg itg fus par', Y < -80), 80), ('whole', True, of('occ', Y > -25), of('ifg mfg sfg', Y < -135), 90),
                          ('hook', Y < -75, of('mtg itg par', Y < -90), of('ifg sfg mfg', (Y < -115) & (Z < 1568)), 50), ('belt', side < 15, of('cin sfg', Y < -120), of('cin spl occ', Y > -62), 70)):
    bundles[n] = [l for s, h in half.items() for l in threads(f'{n}_{s}', m & h & ok, a & h, b & h, many)], 140, None
# From one fold to the next.
m = white & (away(crown) < 15)
bundles['next'] = [l for a, b in (('sfg', 'mfg'), ('mfg', 'ifg'), ('pre', 'post'), ('post', 'spl smg'), ('ang', 'occ spl'), ('mtg', 'itg'), ('mfg', 'pre'), ('smg', 'ang'))
                   for s, h in half.items() for l in threads(f'next_{a}_{s}', m & h, of(a) & h, of(b) & h, 17)], 222, .5
# The small brain: round the stem and into its folds, from one side of it to the other, up to the middle, and down.
m = closed(small | (stem & (Z < 1540)), 3) & ~water; folds = skin(small); back = folds & (Y > -50)
ring = [threads('ring_' + s, m & h & ~((side < 7) & (Y > -76) & (Y < -60)) & (Z > 1485), folds & h & ((Y > -45) | (side > 25)), h & stem & (side < 1.6) & (Y < -78) & (Z > 1504) & (Z < 1530), 200) for s, h in half.items()]
bundles['ring'] = meet(*ring), 62, .5
bundles['loops'] = threads('loops', small & (Y > -62), folds & half['left'] & (side > 18), folds & half['right'] & (side > 18), 150, hold=False), 92, .5
bundles['up'] = [l[::-1] for l in threads('up', closed(small | stem | core, 4) & ~water & (Z > 1495), back, core & (side < 12), 120)], 92, 0
bundles['down'] = [l[::-1] for l in threads('down', (m | stem) & ~((Z < 1520) & (Y < -80)), back, stem & (Z < 1470), 100)], 2, 0
# The arch under the bridge, from the hippocampus over the middle to the front. It lies free, so this one is drawn.
way = np.array([[27, -92, 1534], [28, -76, 1538], [24, -60, 1549], [15, -54, 1561], [7, -64, 1566.5], [4.5, -80, 1567], [4, -96, 1564], [4.5, -106, 1556], [4.5, -108, 1546], [4, -100, 1536]], float)
t = np.linspace(0, 1, len(way)); wide = np.array([6, 5, 4, 3.4, 2.2, 1.7, 1.7, 1.8, 2, 3])
for s in (1, -1):
    for _ in range(42):
        a, r = rng.uniform(0, 2 * np.pi), np.sqrt(rng.random()); q = way + np.c_[np.cos(a) * np.ones(10), .5 * np.sin(a) * np.ones(10), np.sin(a) * np.ones(10)] * (wide * r)[:, None]
        l = soft(even(q, 120), 9) * [s, 1, 1] + [MID[0], 0, 0]; bundles.setdefault('arch', ([], 98, 0))[0].append(l[::-1])
say({k: len(v[0]) for k, v in bundles.items()})

# ---- from lines to the file

# No thread is as smooth as water. All of them together waver a little, and each one a little by itself.
waver = np.stack([ni.gaussian_filter(rng.standard_normal(CELLS), 5) for _ in range(3)]); waver *= 1.0 / waver.std()
lines, late, kind = [], [], []
lost = 0
for b, (name, (ls, first, where)) in enumerate(bundles.items()):
    for l in ls:
        l = soft(l, 3.2)
        for e in (0, -1):                                                                 # a little way into the gray matter
            if name in ('crown', 'down') and e == 0 or name == 'arch': continue
            a, c = (l[0], l[3]) if e == 0 else (l[-1], l[-4]); d = (a - c) / (np.linalg.norm(a - c) + 1e-9); more = a + d * np.arange(1, 4)[:, None] * rng.uniform(.3, 1.1)
            l = np.concatenate([more[::-1], l]) if e == 0 else np.concatenate([l, more])
        n = len(l); own = ni.gaussian_filter1d(rng.standard_normal((n + 60, 3)), 11, axis=0)[30:30 + n] * 2.2
        l = l + np.stack([look(w, l) for w in waver], 1) + own * .35
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(l, axis=0), axis=1))]
        # More points where it bends, so that it is round from close by.
        u = np.gradient(l, d, axis=0); u /= np.linalg.norm(u, axis=1, keepdims=True); bend = ni.gaussian_filter1d(np.linalg.norm(np.gradient(u, d, axis=0), axis=1), 4); c = np.r_[0, np.cumsum((np.sqrt(bend + .004)[1:]) * np.diff(d))]
        t = np.interp(np.linspace(0, c[-1], POINTS), c, d); q = np.stack([np.interp(t, d, l[:, i]) for i in range(3)], 1)
        s = d[-1] * where if where is not None else d[np.argmin(((l - [MID[0], -80, 1560]) ** 2).sum(1))]
        w = first + np.abs(t - s); u = np.diff(q, axis=0); u /= np.linalg.norm(u, axis=1, keepdims=True)
        if w.max() > LONG - 10 or (u[1:] * u[:-1]).sum(1).min() < -.2: lost += 1; continue   # went astray: far too long a way, or turned back
        lines.append((q - MID) / 100 @ np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]])); late.append(w + rng.uniform(0, 9)); kind.append(b)
lines, late, kind = np.array(lines), np.array(late), np.array(kind)
middle = lines[:, POINTS // 2]; rank = lambda v: np.argsort(np.argsort(v)) * 255 // len(v)
around = rank(np.arctan2(middle[:, 1] + .05, middle[:, 0])); deep = np.zeros(len(lines), int)
for i in range(32): on = around // 8 == i; deep[on] = rank(-middle[on, 2])                    # the same many in every stretch of the tunnel, all around it
order = np.lexsort((rng.random(len(lines)),)); lines, late, kind, around, deep = lines[order], late[order], kind[order], around[order], deep[order]
low = lines.reshape(-1, 3).min(0); size = float((lines.reshape(-1, 3).max(0) - low).max()); print('longest way', late.max(), 'mm,', lost, 'threads went astray')
# In each quarter neighbors in the list are neighbors around the middle, because that packs better.
q = len(lines) // 4; order = np.concatenate([i * q + np.argsort(kind[i * q:(i + 1) * q if i < 3 else None] * 1000 + around[i * q:(i + 1) * q if i < 3 else None]) for i in range(4)]); lines, late, kind, around, deep = lines[order], late[order], kind[order], around[order], deep[order]
out = {'extra': {'threads': len(lines), 'points': POINTS, 'long': LONG / 100, 'steps': STEPS, 'bundles': list(bundles)}, 'low': low.tolist(), 'size': size,
       'place': Numbers(np.round((lines - low) / size * STEPS), 'u2', 3), 'late': Numbers(np.round(np.clip(late / LONG, 0, 1) * STEPS), 'u2', 1),
       'kind': Numbers(np.stack([kind, around, deep, rng.integers(0, 256, len(lines))], 1), 'u1', 4)}
tight(out, os.path.join(OUT, 'fibers.json')); say(len(lines), 'threads')
np.save(os.path.join(KEEP, 'fibers_all.npy'), lines)
