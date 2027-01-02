# The skeleton of the chest for the dive (public/real/chest.json), out of the body scan of BodyParts3D.
#
#   BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution 4.0 International.
#   https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html, the "part of" tree, version 4.0:
#   partof_BP3D_4.0_obj_99.zip unpacked into <scan>/bp3d/, and partof_element_parts.txt beside it.
#
#   python art/chest.py <scan> public/real <scratch>      needs bpy. <scratch> keeps finished bones, so that the next time is short
#
# HOW IT IS MEANT TO BE DRAWN. Bone is a hard shell with sponge in it. So there are two closed nets in one list: the outside of
# the bones, and the marrow, which is the inside of their shell. Between the two lies the shell, and its true width is the width
# of the bright edges. Cartilage and disks have no marrow. Draw both sides of every triangle and let it add up, without depth.
#   a) Real, like a scanner: every triangle adds its distance from the eye (times 1, or -1 if it faces you); on the marrow the
#      other way round. What is left after all of them is the meters of shell on this line of sight. The same with the marrow
#      alone gives the meters of sponge. Light = a * shell + b * sponge * grain. Numbers stay small if the
#      distance is counted from the heart. Cartilage is a net of its own beside the bone and adds its meters too, much weaker.
#   b) Simple: every triangle of the outside adds thick / |cos|, at most about 4 mm. thick is in the fourth number of the normal.
#      A little of this on the cartilage gives it the fine edge that makes it a thing and not a shadow.
#
# The file: { extra: { origin, bones, outside }, parts: [one] }, and in the part
#   place   Uint16 x 3, * size / 65535 + low = meters. x to the right as seen from the front (the body's left), y up, z to you.
#           Zero is extra.origin in the scan (mm; x to the body's left, y back, z up): the middle of the heart's chambers.
#   normal  Int8 x 4. The fourth is how thick the shell is right here, in fiftieths of a millimeter, > 0 on the outside.
#           Where it is < 0, it is the marrow (the same thickness), and its normal points out of the bone as well.
#   kind    Uint8 x 4: bone 255 .. cartilage 0; sponge: 0 in the middle of a shaft .. 255 at a joint; number of the bone
#           (its name is extra.bones[number]); open to all sides 255 .. hidden 0
#   index   triangles: all of the outside first, extra.outside of them, then the marrow

import json, os, pickle, re, sys, time
import numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import chest_kit as K
from chest_kit import Box, both, minus, mix, smooth, unit
from tight import Numbers, tight

ORIGIN = np.array([20., -122., 1228.])
COUNT = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split()
SIDES = ('left', 'right')


class Scan:
    def __init__(self, folder):
        self.folder = os.path.join(folder, 'bp3d/partof_BP3D_4.0_obj_99/'); self.files = {}; self.known = {}
        for l in open(os.path.join(folder, 'partof_element_parts.txt')):
            _, n, e = l.rstrip('\n').split('\t')[:3]; self.files.setdefault(n, set()).add(e)

    def raw(self, name):
        if name not in self.known:
            (e,) = self.files[name]; v, f, left = K.read(self.folder + e + '.obj'); self.known[name] = v, f
            if left: print('  ', name, 'has', left, 'open edges')
        return self.known[name]

    def fine(self, name, edge=1.3):
        """Round, with triangles of about this size."""
        v, f = self.raw(name); return K.round_(v, f, int(np.clip(round(np.sqrt(np.mean(np.sum((v[f[:, 0]] - v[f[:, 1]]) ** 2, 1))) / edge), 1, 8)))


# ---- the line through a rib

class Line:
    """A curve with a frame: t along it, out away from the chest, up. half: how wide the bone is there, out and up."""
    def __init__(self, p, out, half, step=.5):
        from scipy.interpolate import CubicSpline, make_smoothing_spline
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); self.long = s[-1]; q = np.arange(0, s[-1], step); self.s = q
        line = [make_smoothing_spline(s, p[:, c], lam=60.) if len(s) > 6 else CubicSpline(s, p[:, c]) for c in range(3)]
        self.p = np.stack([l(q) for l in line], 1); self.t = unit(np.stack([l.derivative()(q) for l in line], 1))
        o = np.stack([np.interp(q, s, out[:, c]) for c in range(3)], 1); o = unit(o - (o * self.t).sum(1, keepdims=True) * self.t); self.out = o
        self.up = np.cross(self.t, o); self.up *= np.sign(self.up[:, 2].mean()); self.half = np.stack([np.interp(q, s, half[:, c]) for c in range(2)], 1); self.tree = cKDTree(self.p)

    def at(self, x):
        """Where points lie: along, out, up, and the two half widths there."""
        _, i = self.tree.query(x); r = x - self.p[i]; return self.s[i] + (r * self.t[i]).sum(1), (r * self.out[i]).sum(1), (r * self.up[i]).sum(1), self.half[i]


def rib_line(v, f, axis=(0., -95.)):
    """Through the middle of a rib, from its head to the front."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    v, f = K.round_(v, f, 2); e = np.concatenate([f[:, :2], f[:, 1:], f[:, [2, 0]]]); g = coo_matrix((np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1), e.T), (len(v),) * 2).tocsr()
    d = dijkstra(g, False, np.abs(v[:, 0]).argmin()); rows = []
    for a in np.arange(0, d.max() - 3, 6):
        q = v[(d >= a) & (d < a + 9)]
        if len(q) > 8: rows.append(q.mean(0))
    p = np.array(rows); p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4; t = unit(np.gradient(p, axis=0)); out = []; half = []
    for i in range(len(p)):
        q = v[np.linalg.norm(v - p[i], axis=1) < 16] - p[i]; q = q[np.abs(q @ t[i]) < 3]
        a = q - (q @ t[i])[:, None] * t[i]; w, u = np.linalg.eigh(a.T @ a); o = u[:, 1]; away = np.array([p[i, 0] - axis[0], p[i, 1] - axis[1], 0]); o = o * np.sign(o @ away); out.append(o)
        half.append((np.ptp(a @ o) / 2, np.ptp(a @ np.cross(t[i], o)) / 2))
    out, half = np.array(out), np.array(half); k = np.ones(7) / 7; pad = lambda a: np.pad(a, ((3, 3), (0, 0)), 'edge')
    out = unit(np.stack([np.convolve(pad(out)[:, c], k, 'valid') for c in range(3)], 1)); half = np.stack([np.convolve(pad(half)[:, c], k, 'valid') for c in range(2)], 1)
    return Line(p, out, half)


def bar(box, line, far):
    """A flat round bar along a line, as distances."""
    p = box.points(np.ones(box.n[::-1], bool)); i = np.flatnonzero(np.isfinite(line.tree.query(p, distance_upper_bound=far)[0])); s, o, u, h = line.at(p[i])
    r = np.sqrt((o / h[:, 0]) ** 2 + (u / h[:, 1]) ** 2 + 1e-6); g = np.sqrt((o / h[:, 0] ** 2) ** 2 + (u / h[:, 1] ** 2) ** 2 + 1e-9); q = np.maximum(r * (r - 1) / g, -h.min(1)); m = h.min(1); end = np.maximum(-s, s - line.long + m)
    d = np.full(len(p), 3., np.float32); d[i] = np.clip(np.where(end > 0, np.hypot(np.maximum(q + m, 0), end) - m, q), -3, 3); return d.reshape(box.n[::-1])


# ---- the bones

def gristle_line(side, i, lines, made):
    """The cartilage of ribs 8 to 10, which the scan doesn't have: on from the end of the rib, round, up, and along the lower edge
    of the one above until it is lost in it."""
    sx = 1 if side == 'left' else -1; m = np.array([sx, 1, 1]); l = lines[side, i]; a = l.p[-4]; t = unit(a - l.p[-50]); h = l.half[-30] * [1., .95]; v = made[side, i - 1][0]
    def edge(x, deep): near = v[np.abs(v[:, 0] * sx - x) < 3]; return near[near[:, 2] < near[:, 2].min() + 2.5].mean(0) + [0, 0, -deep]
    end = np.array({7: (3.2, 4.2), 8: (2.9, 3.7), 9: (2.6, 3.2)}[i]); way = {7: [(103, -177, 1073.5), (90, -189, 1083.5)], 8: [(113, -152, 1046), (106, -165, 1053)], 9: [(115, -130, 1024), (112, -144, 1029)]}[i]
    last = {7: (77, 62), 8: (97, 86), 9: (109, 103)}[i]; p = np.array([a - t * 12, a, a + t * 7, *[np.array(w) * m for w in way], edge(last[0], end[1] * .9), edge(last[1], end[1] * .1)])
    from scipy.interpolate import CubicSpline
    x = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** .7)]); k = np.linspace(0, 1, 60); p = CubicSpline(x, p)(k * x[-1])
    return Line(p, unit(p * [1, 1, 0] - [0, -95, 0]), mix(h[None], end[None], smooth(.2, .9, k)[:, None]))


def rib(scan, side, i, lines, made, h=.5):
    name = f'{side} {COUNT[i]}'; nets = [scan.fine(name + ' rib')]; line = lines[side, i]; on = None
    if i < 7: nets.append(scan.fine(name + ' costal cartilage', 1.))
    spots = np.concatenate([n[0] for n in nets])
    if 7 <= i < 10: on = gristle_line(side, i, lines, made); spots = np.concatenate([spots, on.p - 8, on.p + 8])
    box = Box(spots.min(0), spots.max(0), h); d = box.distance(*nets[0]); soft = None
    near = np.flatnonzero(d.ravel() < 2.9); s, o, u, half = line.at(box.points(d < 2.9)); q = d.ravel()[near]; k = s / line.long; deep = {0: 0, 1: .45, 10: .5, 11: 0}.get(i, 1.)
    if deep:
        # The groove for vein, artery and nerve on the inside, right above the lower edge, and the lip outside of it that hangs down.
        there = deep * smooth(.1, .2, k) * smooth(.84, .62, k); a, b = half[:, 1] * .9, half[:, 0] * .95
        lip = np.hypot(np.maximum(np.abs(u + a * .86) - 1.5, 0), o - b * .22) - .95; q = mix(q, both(q, lip, 2.2), there)
        groove = np.hypot(o + b * 1.02, u + a * .6) - 2.35; q = mix(q, minus(q, groove, .9), there); d.ravel()[near] = q
    if i < 7:
        soft = box.distance(*nets[1])
        if i == 6: soft = K.planed(soft, h, 1.9)       # the scan leaves horns at its end and where the sixth leans on it
    elif on is not None: soft = np.maximum(bar(box, on, 13), .25 - box.distance(*made[side, i - 1]))   # as far as the one above
    return box, d, soft


def turned(p, c, axis, deg):
    a = np.radians(deg); k = unit(np.array(axis, float)); q = p - c; return c + q * np.cos(a) + np.cross(k, q) * np.sin(a) + k * (q @ k)[:, None] * (1 - np.cos(a))


def arm(scan, side):
    """In the scan the arms are spread and the palms turned to the front. Here they hang, a little bent, beside the body."""
    sx = 1 if side == 'left' else -1; out = {}; v, f = scan.fine(side + ' humerus', 1.6); top = v[(v[:, 2] > v[:, 2].max() - 26) & (v[:, 0] * sx < 163)]
    A = np.c_[2 * top, np.ones(len(top))]; c = np.linalg.lstsq(A, (top ** 2).sum(1), rcond=None)[0][:3]   # the middle of the ball
    low = v[v[:, 2] < v[:, 2].min() + 14].mean(0); long = unit(low - c)
    def hang(p): p = turned(p, c, long, -24 * sx); p = turned(p, c, (0, 1, 0), 8.5 * sx); return turned(p, c, (1, 0, 0), -3)
    for n in ('humerus', 'ulna', 'radius'):
        v, f = scan.fine(f'{side} {n}', 1.6)
        if n != 'humerus': v = turned(v, low, np.cross(long, [0, -1, 0]), 12)
        out[n] = hang(v), f
    return out, c


# ---- all of them

FINE = float(os.environ.get('FINE', 1.))   # more makes all nets coarser

NECK = ('second', 'third', 'fourth', 'fifth', 'sixth', 'seventh')
SPINE = [f'{n} cervical' for n in NECK] + [f'{n} thoracic' for n in COUNT] + [f'{n} lumbar' for n in COUNT[:3]]
# How thick the shell is in the middle of a shaft and at a joint, from how far away a joint is felt (mm), how coarse the net is (mm)
KINDS = {'rib': (1.25, .8, 5, 24, .205), 'vertebra': (.95, .7, 7, 15, .29), 'disk': (0, 0, 1, 2, .5), 'sternum': (1., .8, 3, 14, .25), 'scapula': (1.1, .85, 6, 24, .25),
         'clavicle': (2.1, .9, 6, 38, .2), 'humerus': (3.8, 1.1, 14, 60, .28), 'forearm': (2.6, 1.1, 10, 45, .45)}


def disk_of(scan, n):
    if n == 'second cervical': return 'intervertebral disk of axis'
    for k in (f'intervertebral disk of {n} vertebra', f'{n} intervertebral symphysis', 'intervertebral disk'):
        if len(scan.files.get(k, ())) == 1: return k


def seen(p, n):
    """How far off a spot with this normal may be, compared with the outline of something that is seen best. More on what faces
    the eye, behind, outside of the picture, and where the sight goes to the heart or through it, because the game lets all
    bones fade there (`clears` in heart.js). The eye moves as in `look` there."""
    turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); q = turn(p - ORIGIN) / 1000; n = turn(n); clear = np.zeros(len(q)); out = np.full(len(q), 9.); face = np.ones(len(q))
    for k in (0, .5, 1):
        far, side, high = .75 - .14 * k, .15 - .26 * k, .016 * (1 - k * k * (3 - 2 * k)); eye = np.array([np.sin(side) * far, high + .03 * (1 - k) * far, np.cos(side) * far]); way = unit(q - eye); past = []
        for at, size in (((.002, 0, 0), (.064, .058, .06)), ((-.004, .055, 0), (.045, .046, .05))):
            o, w = (eye - at) / size, way / size; past.append(np.linalg.norm(o - w * ((w @ o) / (w * w).sum(1))[:, None], axis=1))
        clear = np.maximum(clear, smooth(.94, 1.12, np.minimum(*past))); out = np.minimum(out, np.abs(q[:, 1] - high) / ((far - q[:, 2]) * np.tan(np.radians(12)))); face = np.minimum(face, np.abs((n * way).sum(1)))
    return mix(2.6, 1, clear) * (1 + 4 * smooth(1., 1.4, out)) * (1 + .25 * smooth(-.02, -.1, q[:, 2])) * (.8 + .6 * smooth(.25, .8, face))


def finish(box, bone, soft, kind, touch, number):
    """Distances become nets: outside, marrow and cartilage, each closed. Rows of (0 outside or 1 marrow, place, normal and thickness, kinds, triangles)."""
    thick, thin, near, far, err = KINDS[kind]; from scipy.ndimage import gaussian_filter, maximum_filter
    sponge = lambda p: smooth(far, near, touch.query(p)[0]) if touch is not None else np.zeros(len(p)); shell = lambda p: mix(thick, thin, sponge(p)); res = []
    def add(d, err, layer, hard, least=None):
        v, f = box.net(d)
        if len(f): v, f = K.pieces(v, f, least)
        if len(f) < 60: return
        v = box.onto(d, v, 2); v, f = K.fewer(v, f, 1 / seen(v[f].mean(1), K.normals(v, f)[1]) ** 2, err * err * FINE); n = unit(box.slope(d, v, .6)); t = np.clip(shell(v) * 50, 1, 127) / 127 if hard else np.full(len(v), 25 / 127)
        res.append((layer, v, np.c_[n, -t if layer else t], np.stack([np.full(len(v), hard), 255 * sponge(v), np.full(len(v), number), np.full(len(v), 255.)], 1), f))
    bone = gaussian_filter(bone, .7)
    if soft is not None:
        # Bone and cartilage grow together without a step. The wall between them is where both are equally near.
        soft = gaussian_filter(soft, 1.5); one = both(bone, soft, 2.4); wall = (bone - soft) * .6; bone, soft = np.maximum(one, wall), np.maximum(one, -wall)
    if not thick: add(gaussian_filter(K.filled(bone, box.h, 1.), 1.2), err, 0, 0.); return res
    add(bone, err, 0, 255.)
    q = bone.ravel().copy(); i = np.flatnonzero((q < 0) & (q > -thick - 2.5)); deep = maximum_filter(-bone, int(6 / box.h)).ravel()[i]   # where bone is a thin plate, it is hard all through
    z, y, x = np.unravel_index(i, bone.shape); q[i] += shell(box.low + np.stack([x, y, z], 1) * box.h) + 1.4 * smooth(*((1.7, 1.) if kind == 'vertebra' else (2.5, 1.5)), deep); q = gaussian_filter(q.reshape(bone.shape), .8); add(q, err * 2.4, 1, 255., .03)
    if soft is not None: add(soft, err * 1.5, 0, 0.)
    return res


def main(src, folder, scratch):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); os.makedirs(scratch, exist_ok=True); scan = Scan(src); lines = {}; made = {}; raw = {}; t0 = time.time()
    for side in SIDES:
        for i in range(12): lines[side, i] = rib_line(*scan.raw(f'{side} {COUNT[i]} rib')); raw[f'{side} {COUNT[i]} rib'] = scan.raw(f'{side} {COUNT[i]} rib')
        for i in range(7): raw[f'{side} {COUNT[i]} costal cartilage'] = scan.raw(f'{side} {COUNT[i]} costal cartilage')
        raw[f'{side} scapula'] = scan.raw(f'{side} scapula'); v, f = scan.raw(f'{side} clavicle'); inner = v[np.abs(v[:, 0]).argsort()[:30]].mean(0); sx = np.sign(inner[0])
        raw[f'{side} clavicle'] = turned(v, inner, (0, 1, 0), 2.3 * sx) + np.clip((v[:, :1] * sx - 30) / 110, 0, 1) * [1.6 * sx, 0, 0], f    # its outer end lies level with the shoulder blade
        for n, m in arm(scan, side)[0].items(): raw[f'{side} {n}'] = m
    for n in SPINE:
        raw[n + ' vertebra'] = scan.raw('axis' if n == 'second cervical' else n + ' vertebra')
        if n != SPINE[-1]: raw[n + ' disk'] = scan.raw(disk_of(scan, n))
    for n in ('manubrium', 'body of sternum', 'xiphoid process'): raw[n] = scan.raw(n)
    # Where bones touch each other: there the shell is thin and there is sponge behind it.
    dots = {}; rng = np.random.default_rng(1)
    for n, (v, f) in raw.items():
        p = v[f]; a = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1); j = rng.choice(len(f), 9000, p=a / a.sum()); w = rng.dirichlet((1, 1, 1), 9000); dots[n] = (p[j] * w[:, :, None]).sum(1)
    names = list(dots); every = np.concatenate([dots[n] for n in names]); whose = np.repeat(np.arange(len(names)), 9000)
    def touch(*mine):
        me = np.isin(whose, [names.index(n) for n in mine]); p = every[me]; d, _ = cKDTree(every[~me]).query(p, distance_upper_bound=6.); arm_ = any(k in mine[0] for k in ('humerus', 'scapula', 'clavicle', 'ulna', 'radius'))
        p = p[d < (4. if arm_ else 1.2)]; return cKDTree(p) if len(p) else None

    bones = []; say = lambda n, r: print(f'{time.time() - t0:5.0f} s  {n}: ' + ', '.join(str(len(x[4])) for x in r), flush=True)
    only = os.environ.get('ONLY')
    def one(name, kind, mine, shape, keep=None):
        if only and not re.search(only, name): return
        path = os.path.join(scratch, name.replace(' ', '_') + '.pkl')
        if os.path.exists(path): r = pickle.load(open(path, 'rb'))
        else: r = finish(*shape(), kind, touch(*mine), 0); pickle.dump(r, open(path, 'wb')); say(name, r)
        bones.append((name, r))
        if keep: made[keep] = r[-1][1], r[-1][4]
    def plain(*parts, edge=1.3, h=.5, band=3., fill=0):
        nets = [parts[0]] if len(parts) == 1 else parts; nets = [K.round_(v, f, int(np.clip(round(np.sqrt(np.mean(np.sum((v[f[:, 0]] - v[f[:, 1]]) ** 2, 1))) / edge), 1, 8))) for v, f in nets]; p = np.concatenate([n[0] for n in nets]); box = Box(p.min(0), p.max(0), h); d = box.distance(*nets[0], band)
        for n in nets[1:]: d = both(d, box.distance(*n, band), 1.6)
        return box, K.filled(d, h, fill) if fill else d, None
    for side in SIDES:
        for i in range(12): n = f'{side} {COUNT[i]} rib'; one(n, 'rib', [n], lambda: rib(scan, side, i, lines, made), (side, i))
        one(f'{side} scapula', 'scapula', [f'{side} scapula'], lambda: plain(raw[f'{side} scapula'], h=.45))
        one(f'{side} clavicle', 'clavicle', [f'{side} clavicle'], lambda: plain(raw[f'{side} clavicle'], band=3.5))
        one(f'{side} humerus', 'humerus', [f'{side} humerus'], lambda: plain(raw[f'{side} humerus'], h=.7, band=6., fill=3.2))
        for n in ('ulna', 'radius'): one(f'{side} {n}', 'forearm', [f'{side} {n}'], lambda: plain(raw[f'{side} {n}'], h=1., band=5.))
    one('manubrium', 'sternum', ['manubrium'], lambda: plain(raw['manubrium']))
    one('sternum', 'sternum', ['body of sternum', 'xiphoid process'], lambda: plain(raw['body of sternum'], raw['xiphoid process']))
    for n in SPINE:
        one(n + ' vertebra', 'vertebra', [n + ' vertebra'], lambda: plain(raw[n + ' vertebra']))
        if n != SPINE[-1]: one(n + ' disk', 'disk', [n + ' disk'], lambda: plain(raw[n + ' disk']))
    save(folder, bones)


def order(f, n):
    """Triangles one beside the other, so that the lists pack well."""
    from collections import deque
    around = [[] for _ in range(n)]
    for t, q in enumerate(f.tolist()):
        for c in q: around[c].append(t)
    done = np.zeros(len(f), bool); out = []; F = f.tolist()
    for s in range(len(f)):
        if done[s]: continue
        done[s] = True; row = deque([s])
        while row:
            t = row.popleft(); out.append(t)
            for c in F[t]:
                for x in around[c]:
                    if not done[x]: done[x] = True; row.append(x)
    return f[out]


def hidden(P, N, I):
    """How open every corner is: rays all around, as far as 50 mm."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(P.tolist(), I.tolist()); k = np.arange(28) + .5; z = 1 - 2 * k / 28; a = np.pi * (1 + 5 ** .5) * k; D = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1); out = np.empty(len(P))
    for i, (p, n) in enumerate(zip(P, N)):
        c = D @ n; free = all_ = 0.
        for j in np.flatnonzero(c > .05):
            all_ += c[j]; h = tree.ray_cast(Vector(p + n * .25), Vector(D[j]), 50.); free += c[j] * (1 if h[0] is None else min(1, (h[3] / 50) ** .7))
        out[i] = free / all_
    return out


def save(folder, bones):
    """One list for all: the outside of every bone, then the marrow."""
    P, N, k, I, at = [], [], [], [], 0; parts = []
    for layer in (0, 1):
        for number, (_, r) in enumerate(bones):
            for l, v, n, q, f in r:
                if l != layer: continue
                f = order(f, len(v)); q = q.copy(); q[:, 2] = number; P.append(v); N.append(n); k.append(q); I.append(f + at); at += len(v)
        parts.append(sum(len(x) for x in I))
    P, N, k, I = map(np.concatenate, (P, N, k, I)); first = np.unique(I.ravel(), return_index=True)[1]; rank = I.ravel()[np.sort(first)]; new = np.full(len(P), -1); new[rank] = np.arange(len(rank)); P, N, k, I = P[rank], N[rank], k[rank], new[I]
    outside = N[:, 3] > 0; k[:, 3] = 255 * hidden(P, N[:, :3], I[:parts[0]]) if not os.environ.get('FAST') else 255
    turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); p = turn(P - ORIGIN) / 1000; n = np.c_[turn(N[:, :3]), N[:, 3]]
    lo = p.min(0); size = float((p.max(0) - lo).max())
    # Finer than it can be seen would only cost bytes: 0.04 mm for a place, a degree for a normal.
    step = lambda a, n: np.round(a / n) * n
    tight({'extra': {'origin': ORIGIN.tolist(), 'bones': [b[0] for b in bones], 'outside': parts[0]}, 'parts': [{'material': 'chest', 'corners': len(p), 'faces': len(I), 'low': lo.tolist(), 'size': size,
           'place': Numbers(np.minimum(step((p - lo) / size * 65535, 4), 65532), 'u2', 3), 'normal': Numbers(np.clip(step(n * 127, 2), -126, 126).astype(np.int8), 'i1', 4),
           'kind': Numbers(np.where([False, False, True, False], k, np.minimum(step(k, 8), 255)), 'u1', 4), 'index': Numbers(I.ravel(), 'u4' if len(p) > 65535 else 'u2', 3)}]}, os.path.join(folder, 'chest.json'))
    print(f'{parts[0]} triangles outside, {len(I) - parts[0]} marrow, {len(p)} corners, {len(bones)} bones')


if __name__ == '__main__': main(*sys.argv[1:4])
