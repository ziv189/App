# What all hard things of the skier are made with. A part is a net of points with a place on the one picture that all gear
# shares, the bones it hangs on, and a way to paint itself. Two kinds: `Sheet`, rows by columns of points, bent any way you
# like, and `Plate`, an outline raised from the ground like a cookie, which takes its picture from straight above.
# Left things are the right ones seen in a mirror and share their pictures.
import json, os
import cv2
import numpy as np
from skier_parts import noise, step

HERE = os.path.dirname(os.path.abspath(__file__))
SHAPES = json.load(open(os.path.join(HERE, 'sheet_shapes.json')))['shapes']
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
mix = lambda a, b, k: np.asarray(a) + (np.asarray(b) - np.asarray(a)) * np.asarray(k)[..., None]
bell = lambda x, w: np.exp(-(x / w) ** 2)
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
power = lambda a, q: np.sign(a) * np.abs(a) ** (2 / q)
traced = lambda shape, part: np.array(SHAPES[shape]['parts'][part]['points'], float)
KNIT, WOVEN, LEATHER, SATIN = 0, 1, 2, 3        # the small patterns of src/view/real/skiergrain.js

def soft(p, n=8, closed=True, rough=.0005):
    """The same line without the corners of the pixels it was traced from, and with points at even steps of `n` a centimeter."""
    from scipy.interpolate import splev, splprep
    p = np.asarray(p, float); q = np.vstack([p, p[:1]]) if closed else p; t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; keep = np.r_[True, np.diff(t) > 1e-6]; k, _ = splprep(q[keep].T, u=t[keep], s=len(q) * rough ** 2, per=closed)
    return np.stack(splev(np.linspace(0, t[-1], max(12, int(t[-1] * n * 100)), endpoint=not closed), k), 1)

def outward(p, by):
    """A closed shape made larger all round, with sharp corners."""
    p = np.asarray(p, float); p = p if (p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]).sum() > 0 else p[::-1]; d = unit(np.roll(p, -1, 0) - p); n = np.stack([d[:, 1], -d[:, 0]], 1); a, b = np.roll(n, 1, 0), n; m = a + b; return p + m * (by / np.maximum((m * b).sum(1), .3))[:, None]

def _look(a, x, y, other):
    """A picture read between its pixels. OpenCV does that only in 32 steps, which one would see at an edge."""
    h, w = a.shape; out = (x < 0) | (y < 0) | (x > w - 1) | (y > h - 1); x, y = np.clip(x, 0, w - 1.001), np.clip(y, 0, h - 1.001); i, j = x.astype(int), y.astype(int); f, g = x - i, y - j
    return np.where(out, other, (a[j, i] * (1 - f) + a[j, i + 1] * f) * (1 - g) + (a[j + 1, i] * (1 - f) + a[j + 1, i + 1] * f) * g)

class Drawing:
    """A table to draw outlines on. Everywhere it knows how far inside of a shape a spot is, so that edges are clean."""
    def __init__(self, left, top, right, bottom, step_=.00025): self.box, self.step, self.size = (left, top), step_, (int((bottom - top) / step_), int((right - left) / step_))
    def inside(self, *shapes, cut=()):
        a = np.zeros(self.size, np.uint8); at = lambda p: np.round((np.asarray(p) - self.box) / self.step * 16).astype(np.int32)
        for p in shapes: cv2.fillPoly(a, [at(p)], 1, cv2.LINE_8, 4)
        for p in cut: cv2.fillPoly(a, [at(p)], 0, cv2.LINE_8, 4)
        d = lambda x: cv2.distanceTransform(x, cv2.DIST_L2, 5).astype(np.float32); return (d(a) - d(1 - a)) * self.step
    def near(self, *lines, closed=False):
        """How far from a line."""
        a = np.ones(self.size, np.uint8); cv2.polylines(a, [np.round((np.asarray(p) - self.box) / self.step * 16).astype(np.int32) for p in lines], closed, 0, 1, cv2.LINE_8, 4); return cv2.distanceTransform(a, cv2.DIST_L2, 5).astype(np.float32) * self.step
    def at(self, field, x, y, other=-.05): return _look(field, (x - self.box[0]) / self.step - .5, (y - self.box[1]) / self.step - .5, other)

class Part:
    """`hold`: [(bone, share)], a share is a number or one for each point. `px`: size on the picture. `grain`: which small pattern,
    how often it repeats across and down, and how strong. `bare`: 1 sees all of the sky, whatever the picture says, 2 paints itself how much it sees. `edge`: degrees over which the net has a real edge."""
    def __init__(self, name, hold, px, paint, mirror, smooth, grain, bare, edge):
        self.name, self.px, self.paint, self.mirror, self.group, self.grain, self.bare, self.edge = name, px, paint, mirror, smooth or name, grain or (0, 0, 0, 0), bare, edge; n = len(self.P); self.hold = [(b, np.broadcast_to(np.asarray(w, float).reshape(-1) if np.ndim(w) else w, n)) for b, w in hold]

class Sheet(Part):
    def __init__(self, name, p, hold, px, paint, mirror=False, smooth=None, inside=None, grain=None, bare=False, edge=180, picture=None, uv=None):
        """`uv`: where each point lies on its picture, if not simply row by row. `inside`: a point for each row, or one point, the sheet looks away from. Or 'x', '-y'...: an arrow it looks along."""
        self.p = p = np.asarray(p, float); r, c = p.shape[:2]; self.picture = picture or name; self.P = p.reshape(-1, 3); j, i = np.meshgrid(np.arange(r), np.arange(c), indexing='ij'); self.free = uv is not None; self.U = np.asarray(uv, float).reshape(-1, 2) if self.free else np.stack([i / (c - 1), j / (r - 1)], -1).reshape(-1, 2)
        a = np.arange(r * c).reshape(r, c); q = np.stack([a[:-1, :-1], a[1:, :-1], a[1:, 1:], a[:-1, 1:]], -1).reshape(-1, 4); n = np.cross(p[1:, :-1] - p[:-1, :-1], p[:-1, 1:] - p[:-1, :-1]); m = (p[:-1, :-1] + p[1:, 1:]) / 2
        if inside is not None:
            way = np.array({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[inside[-1]]) * (-1 if inside[0] == '-' else 1) if isinstance(inside, str) else m - (lambda o: (o[:-1, None] + o[1:, None]) / 2 if o.ndim == 2 else o)(np.asarray(inside, float))
            if (n * way).sum() < 0: q = q[:, ::-1]
        self.T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); super().__init__(name, [(b, np.broadcast_to(np.asarray(w, float), (r, c))) for b, w in hold], px, paint, mirror, smooth, grain, bare, edge)

    def places(self, w, h):
        u, v = np.meshgrid(np.arange(w) / (w - 1), np.arange(h) / (h - 1))
        if self.free: l = (self.p.max((0, 1)) - self.p.min((0, 1))).max(); return u, v, np.stack([u * l, v * l * h / w, 0 * u], -1).astype(np.float32)
        a = self.p; x, y = np.arange(w) / (w - 1) * (a.shape[1] - 1), np.arange(h) / (h - 1) * (a.shape[0] - 1); i, j = np.minimum(x.astype(int), a.shape[1] - 2), np.minimum(y.astype(int), a.shape[0] - 2); f, g = (x - i)[None, :, None], (y - j)[:, None, None]
        row = lambda k: a[k][:, i] * (1 - f) + a[k][:, i + 1] * f; return u, v, (row(j) * (1 - g) + row(j + 1) * g).astype(np.float32)

class Plate(Part):
    """An outline [x, z] between two heights. `top` may be a function of x and z. `soft_`: how far its upper edge is rounded off. `box`: what the picture shows: left, front, right, back."""
    def __init__(self, name, outline, low, top, hold, box, px, paint, soft_=.002, mirror=False, smooth=None, bare=False, picture=None, x0=0., wall=None):
        """`wall`: a spot on the picture, x and z, with a plain color for the sides, which a picture from above can't show."""
        import bpy  # brings mathutils along
        from mathutils import Vector
        from mathutils.geometry import tessellate_polygon
        o = np.asarray(outline, float); o = o if (o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]).sum() > 0 else o[::-1]; n = len(o); high = top if callable(top) else lambda x, z: np.full(len(x), float(top)); lower = low if callable(low) else lambda x, z: np.full(len(x), float(low)); a, b = unit(o - np.roll(o, 1, 0)), unit(np.roll(o, -1, 0) - o); m = np.stack([-(a + b)[:, 1], (a + b)[:, 0]], 1); m = m / np.maximum((m * np.stack([-b[:, 1], b[:, 0]], 1)).sum(1), .5)[:, None]
        rows = [(o, lower(*o.T)), (o, high(*o.T) - soft_), (o, high(*o.T) - soft_), (o + m * soft_ * .35, high(*o.T) - soft_ * .35), (o + m * soft_, high(*o.T))]; self.P = np.concatenate([np.stack([p[:, 0] + x0, y, p[:, 1]], 1) for p, y in rows]); flat = np.concatenate([p for p, _ in rows]); i = np.arange(n); k = (i + 1) % n; T = []
        for r in (0, 2, 3): A, B, C, D = r * n + i, r * n + k, (r + 1) * n + k, (r + 1) * n + i; T += [np.stack([A, C, B], 1), np.stack([A, D, C], 1)]
        cap = np.array(tessellate_polygon([[Vector((x, z, 0)) for x, z in rows[4][0]]])) + 4 * n; v = self.P[cap]; f = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])[:, 1] < 0; cap[f] = cap[f][:, ::-1]; self.T = np.concatenate(T + [cap]); x, z, x1, z1 = box
        v = self.P[self.T[:2 * n]]; out = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]); c = np.stack([np.stack([b[:, 1], 0 * b[:, 0], -b[:, 0]], 1)] * 2).reshape(-1, 3)
        if (out * c).sum() < 0: self.T[:6 * n] = self.T[:6 * n][:, ::-1]
        way = np.r_[0, np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]
        if wall is not None: flat[:2 * n] = np.asarray(wall) + np.stack([np.r_[lower(*o.T), high(*o.T)], np.r_[way, way]], 1) * .08
        self.U = (flat - [x, z]) / [x1 - x, z1 - z]; self.box = box; self.picture = picture or name; super().__init__(name, hold, px, paint, mirror, smooth, None, bare, 40)

    def places(self, w, h):
        u, v = np.meshgrid(np.arange(w) / (w - 1), np.arange(h) / (h - 1)); x, z, x1, z1 = self.box; return u, v, np.stack([x + u * (x1 - x), 0 * u, z + v * (z1 - z)], -1).astype(np.float32)

def put(parts, size, gap=6):
    """Finds every picture a place on the big one: always the lowest free spot, the highest pictures first."""
    line, where = np.full(size, gap), {}
    for name, (w, h) in sorted({p.picture: p.px for p in parts}.items(), key=lambda x: (-x[1][1], -x[1][0])):
        from scipy.ndimage import maximum_filter1d
        y = maximum_filter1d(line, w + gap, origin=-((w + gap) // 2))[gap:size - w - gap]; x = int(y.argmin()) + gap; y = int(line[x:x + w + gap].max())
        if y + h + gap > size: raise ValueError(f'the picture of the gear is too small: {name}, {y + h + gap}')
        where[name] = (x, y); line[x:x + w + gap] = y + h + gap
    print('picture of the gear: filled to', line.max(), 'of', size, f'{sum(w * h for w, h in {p.picture: p.px for p in parts}.values()) / size ** 2:.0%}'); return where

def _normals(P, T, group, edge):
    """A normal for each corner of each triangle: the mean of all that meet there, without those on the other side of an edge."""
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); fn = unit(f); key = np.concatenate([np.round(P * 2e4).astype(np.int64), group[:, None]], 1); _, same = np.unique(key, axis=0, return_inverse=True); same = same.ravel(); ends = same[T].ravel(); face = np.repeat(np.arange(len(T)), 3)
    order = np.argsort(ends, kind='stable'); start = np.flatnonzero(np.r_[True, np.diff(ends[order]) > 0]); stop = np.r_[start[1:], len(order)]; out = np.zeros((len(T) * 3, 3))
    for a, b in zip(start, stop):
        c = order[a:b]; k = face[c]; w = fn[k] @ fn[k].T > np.cos(np.radians(np.minimum(edge[k][:, None], 179.9))); out[c] = w @ f[k]
    return unit(out)

def mesh(b, parts, where, size):
    """Everything as one net: corners with place, normal, uv, bones and shares, grain, and triangles. Mirrored parts come twice."""
    other = lambda n, s: n[:-1] + 'L' if s < 0 and n[-1] == 'R' else n; P, U, I, W, T, G, E, K, R, n = [], [], [], [], [], [], [], [], [], 0; groups = {}
    for s in parts:
        for side in (1, -1) if s.mirror else (1,):
            m = len(s.P); p = s.P * [side, 1, 1]; x, y = where[s.picture]; w, h = s.px; uv = (np.array([x, y]) + .5 + s.U * [w - 1, h - 1]) / size; t = s.T if side > 0 else s.T[:, ::-1]; v = p[t]; t = t[np.linalg.norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]), axis=1) > 1e-10]
            hold = sorted([(b.id[other(k, side)], g) for k, g in s.hold], key=lambda z: -z[1].max())[:4]; ids, sh = np.zeros((m, 4), int), np.zeros((m, 4))
            for k, (bone, g) in enumerate(hold): ids[:, k] = bone; sh[:, k] = g
            kind, across, down, strong = s.grain; P.append(p); U.append(uv); I.append(ids); W.append(sh / sh.sum(1, keepdims=True)); T.append(t + n); G.append(np.full(m, groups.setdefault(s.group, len(groups)))); E.append(np.full(len(t), s.edge)); R.append(np.full(m, side > 0)); K.append(np.column_stack([s.U * [across, down], np.full(m, kind), np.full(m, strong), np.full(m, float(s.bare))])); n += m
    P, U, I, W, T, G, E, K, R = (np.concatenate(a) for a in (P, U, I, W, T, G, E, K, R)); N = _normals(P, T, G, E); c = T.ravel(); key = np.column_stack([c, np.round(N * 100).astype(int)]); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.ravel()
    # Corners in the order in which triangles ask for them. That packs better and is quicker to draw.
    order = np.argsort(first); rank = np.empty(len(order), int); rank[order] = np.arange(len(order)); first = first[order]; c = c[first]; return dict(p=P[c], n=N[first], uv=U[c], index=I[c], share=W[c], grain=K[c], tri=rank[back].reshape(-1, 3), right=R[c])

def pictures(parts, where, size):
    """Lets every part paint itself: color, tilt, rough, metal, and how open to the sky where a part knows that better."""
    out = {k: np.full((size, size, n), f, np.float32) for k, n, f in (('color', 3, .1), ('tilt', 2, 0.), ('rough', 1, .6), ('metal', 1, 0.), ('open', 1, 1.))}; on = np.zeros((size, size), np.uint8)
    for s in {s.picture: s for s in parts[::-1]}.values():
        w, h = s.px; x, y = where[s.picture]; u, v, p = s.places(w, h); got = s.paint(u, v, p); high = got.get('high', np.zeros((h, w))); du, dv = (np.linalg.norm(np.gradient(p, axis=k), axis=2) + 1e-5 for k in (1, 0))
        t = np.stack([-np.gradient(high, axis=1) / du, np.gradient(high, axis=0) / dv], -1); t = t / np.sqrt(1 + (t * t).sum(-1, keepdims=True)); at = (slice(y, y + h), slice(x, x + w)); on[at] = 1; full = lambda a, n: np.broadcast_to(np.asarray(a, np.float32) if np.ndim(a) in (0, 1, 3) else np.asarray(a, np.float32)[..., None], (h, w, n))
        out['color'][at] = full(got['color'], 3); out['tilt'][at] = t; out['rough'][at] = full(got.get('rough', .6), 1); out['metal'][at] = full(got.get('metal', 0.), 1); out['open'][at] = full(got.get('open', 1.), 1)
    out['on'] = on
    for k, a in out.items():
        if k == 'on': continue
        o = on.copy()
        for _ in range(4):
            b_ = cv2.blur(a * o[..., None], (3, 3), borderType=cv2.BORDER_CONSTANT).reshape(a.shape); c = cv2.blur(o.astype(np.float32), (3, 3), borderType=cv2.BORDER_CONSTANT); new = (o == 0) & (c > 0); a[new] = b_[new] / c[new][:, None]; o[new] = 1
    return out
