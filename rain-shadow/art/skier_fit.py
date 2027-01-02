# Lays the nets of skier_cut.py around a body that stands with arms and legs away from itself. The cloth is pulled tight like
# a soap skin over a shape that is larger than the body by the air the clothes have, so every square ends up about
# the same size and nothing is twisted. Gravity and folds come later (skier_drape.py).

import numpy as np
from scipy.sparse import coo_matrix, diags
import skier_cut as cut

def smooth_min(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)

def tube(p, a, b, ra, rb):
    """How far outside of a round bar from a to b, thicker at one end."""
    d = b - a; t = np.clip((p - a) @ d / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)

def trunk(p, rows, q=2.5):
    """A body made of level slices: rows of height, half the width, depth in front, depth behind, middle."""
    t = np.array(rows, float).T; y = np.clip(p[:, 1], t[0, 0], t[0, -1])
    wide, front, back, mid = (np.interp(y, t[0], t[k]) for k in range(1, 5))
    z = p[:, 2] - mid; deep = np.where(z < 0, front, back)
    r = ((np.abs(p[:, 0]) / wide) ** q + (np.abs(z) / deep) ** q + 1e-9) ** (1 / q); return (r - 1) * np.minimum(wide, deep)

class Shape:
    """What the jacket and the pants are laid over, for the pose `m`. `cut`: not how they lie there at first but how large the
    cloth really is: longer legs and sleeves, more air, and a hem, cuffs and a waist that are drawn together."""
    def __init__(self, b, m, cut=False):
        self.j = {n: b.joint(m, n) for n in b.names}; self.b, self.cut = b, cut
        for s in 'LR':
            f = m[b.id['forearm' + s], :3, :3]; self.j['wrist' + s] = self.j['hand' + s]; self.j['end' + s] = self.j['hand' + s] + f @ [0, -.085 if cut else -.02, 0]
            l = m[b.id['shin' + s], :3, :3]; self.j['ankle' + s] = self.j['knee' + s] + l @ [0, -b.size['shin'], 0]; self.j['low' + s] = self.j['ankle' + s] + l @ [0, -.42 if cut else -.02, 0]

    # height, half width, front, back, middle
    JACKET = [(.78, .252, .178, .196, .0), (.84, .256, .182, .200, .0), (.93, .258, .186, .202, .0), (1.02, .258, .186, .200, .0), (1.12, .256, .184, .194, .0), (1.22, .252, .178, .188, .0), (1.32, .244, .168, .182, .002), (1.41, .226, .150, .168, .006), (1.48, .194, .124, .144, .008), (1.54, .140, .098, .112, .006), (1.60, .085, .08, .09, .0)]
    JACKET_CUT = [(.66, .288, .216, .236, .0), (.72, .288, .216, .236, .0), (.82, .286, .214, .232, .0), (.92, .280, .208, .224, .0), (1.02, .270, .196, .206, .0), (1.12, .260, .192, .200, .0), (1.22, .254, .182, .192, .0), (1.32, .244, .168, .182, .002), (1.41, .224, .148, .166, .006), (1.48, .194, .124, .144, .008), (1.54, .140, .098, .112, .006), (1.60, .085, .08, .09, .0)]
    PANTS = [(.80, .200, .144, .172, .0), (.92, .204, .146, .172, .0), (1.0, .196, .134, .160, .0), (1.08, .174, .114, .134, .0), (1.18, .162, .108, .122, .0)]
    PANTS_CUT = [(.76, .214, .160, .192, .0), (.90, .214, .158, .190, .0), (1.0, .204, .142, .174, .0), (1.08, .182, .122, .146, .0), (1.13, .168, .114, .132, .0), (1.18, .162, .108, .122, .0)]

    def jacket(self, p):
        j, c = self.j, self.cut; d = trunk(p, self.JACKET_CUT if c else self.JACKET)
        for s in 'LR':
            a = tube(p, j['upperArm' + s], j['elbow' + s], .112, .108); a = smooth_min(a, tube(p, j['elbow' + s], j['wrist' + s], .108, .100 if c else .090), .03)
            # Both end in a cuff that lies round the glove. The sleeve is longer than the arm, so it bunches up above it.
            w = j['end' + s] - j['elbow' + s]; w = w / np.linalg.norm(w); k = np.clip(((p - j['end' + s]) @ w + (.09 if c else .06)) / .05, 0, 1); a = a + (.030 if c else .020) * k * k * (3 - 2 * k)
            top = j['neck'] + [(-1 if s == 'L' else 1) * .05, -.055, 0]
            a = smooth_min(a, tube(p, top, j['upperArm' + s], .07, .100), .03); d = smooth_min(d, a, .07)
        return smooth_min(d, tube(p, j['neck'] + [0, -.06, .0], j['neck'] + [0, .12, -.012], .088, .084), .05)

    def pants(self, p):
        j, c = self.j, self.cut; d = -smooth_min(-trunk(p, self.PANTS_CUT if c else self.PANTS), p[:, 1] - (.80 if c else .84), .06)
        for s in 'LR':
            a = tube(p, j['thigh' + s] + [0, .02, 0], j['knee' + s], .146 if c else .136, .166 if c else .138); a = smooth_min(a, tube(p, j['knee' + s], j['low' + s], .166 if c else .138, .168 if c else .150), .04); d = smooth_min(d, a, .04)
        return d

def onto(shape, p, rail=None, steps=3):
    """Move points onto the skin of a shape. `rail`: for some of them a flat plane they must not leave (point, arrow)."""
    e = 1e-3
    for _ in range(steps):
        d = shape(p); g = np.stack([(shape(p + np.eye(3)[k] * e) - shape(p - np.eye(3)[k] * e)) / (2 * e) for k in range(3)], 1)
        if rail is not None: i, o, n = rail; g[i] -= (g[i] * n).sum(1, keepdims=True) * n
        p = p - (d / np.maximum((g * g).sum(1), .05))[:, None] * g * .9
        if rail is not None: p[i] -= ((p[i] - o) * n).sum(1, keepdims=True) * n
    return p

def near(d):
    """Which points are tied to which: a matrix that takes the middle of all neighbors."""
    f = d['faces']; e = np.unique(np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1), axis=0)
    a = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (d['n'],) * 2).tocsr(); return a, e

def relax(d, p, shape, rows, rounds=150, pull=.6):
    """Even squares on the shape. `rows`: open edges as (points, middle, arrow); they stay in their plane."""
    a, _ = near(d); rim = np.concatenate([r[0] for r in rows]); on = np.zeros(d['n'], bool); on[rim] = True
    # Along an open edge only the edge itself counts, or it would shrink into the cloth.
    c = a.tocoo(); keep = ~(on[c.row] & ~on[c.col]); a = coo_matrix((c.data[keep], (c.row[keep], c.col[keep])), a.shape).tocsr(); a = diags(1 / np.maximum(np.asarray(a.sum(1)).ravel(), 1)) @ a
    rail = (rim, np.concatenate([np.tile(r[1], (len(r[0]), 1)) for r in rows]), np.concatenate([np.tile(np.asarray(r[2], float) / np.linalg.norm(r[2]), (len(r[0]), 1)) for r in rows]))
    for _ in range(rounds): p = onto(shape, p + pull * (a @ p - p), rail, 1)
    return onto(shape, p, rail, 4)

def round_about(o, axis, ahead, r, n, start=0., way=1):
    """`n` points round an axis, the first at `start` (turns from `ahead`)."""
    axis = axis / np.linalg.norm(axis); ahead = ahead - axis * (ahead @ axis); ahead = ahead / np.linalg.norm(ahead); side = np.cross(axis, ahead)
    a = 2 * np.pi * (start + way * np.arange(n) / n); return o + r * (np.cos(a)[:, None] * ahead + np.sin(a)[:, None] * side)

def first_jacket(d, rows, s, n):
    """A rough start: everything about where it belongs."""
    p = np.zeros((n, 3)); j = s.j; low, front, back = rows['low'], rows['front'], rows['back']; f = cut.FRONT
    def ring(y, wide, deep, a): return np.stack([np.cos(a) * wide, np.full(len(a), y), -np.sin(a) * deep], 1)
    for r in range(low.shape[0]):
        k = r / (low.shape[0] - 1); p[low[r]] = ring(1.33 + (HEM - 1.33) * k, .255, .185, np.arange(2 * f) * np.pi / f)
    w = front.shape[1] - 1
    for b, sheet, z in ((1, front, -1), (-1, back, 1)):
        for r in range(sheet.shape[0] - 1, -1, -1):
            k = 1 - r / (sheet.shape[0] - 1); x = np.linspace(1, -1, w + 1) * b * (.215 - .035 * k); y = 1.33 + k * (.25 - .06 * np.clip(np.abs(x) / .2 - .3, 0, 1))
            p[sheet[r]] = np.stack([x, y, np.full(w + 1, z * (.16 * (1 - k) ** .6 + .0))], 1)
    for side in 'LR':
        g = rows['sleeve' + side]; a, e, w2 = j['upperArm' + side], j['elbow' + side], j['end' + side]; n2 = g.shape[1]
        for r in range(1, g.shape[0]):
            t = r / (g.shape[0] - 1) * (np.linalg.norm(e - a) + np.linalg.norm(w2 - e)); u = np.linalg.norm(e - a)
            o = a + (e - a) / u * t if t < u else e + (w2 - e) / np.linalg.norm(w2 - e) * (t - u); ax = (e - a) if t < u else (w2 - e)
            p[g[r]] = round_about(o, ax, np.array([0, -1., 0]), .09, n2, 0, -1)
    g = rows['collar']; n2 = g.shape[1]
    for r in range(g.shape[0]):
        y = 1.61 - .025 * r; p[g[r]] = np.stack([np.cos(np.arange(n2) * 2 * np.pi / n2) * .085, np.full(n2, y), -np.sin(np.arange(n2) * 2 * np.pi / n2) * .085 - .008], 1)
    return p

HEM = .84

def first_pants(d, rows, s, n):
    p = np.zeros((n, 3)); j = s.j; top = rows['waist']; w = top.shape[1]; a = np.arange(w) * 2 * np.pi / w
    for r in range(top.shape[0]): p[top[r]] = np.stack([np.sin(a) * .185, np.full(w, 1.11 - .19 * r / (top.shape[0] - 1)), np.cos(a) * .135], 1)
    step = rows['step']; k = (np.arange(len(step)) + 1) / (len(step) + 1); p[step] = np.stack([0 * k, .86 - .03 * np.sin(np.pi * k), -.12 + .25 * k], 1)
    for side in 'LR':
        g = rows['leg' + side]; h, e, l = j['thigh' + side], j['knee' + side], j['low' + side]; c = g.shape[1]; half = w // 2
        for r in range(1, g.shape[0]):
            t = r / (g.shape[0] - 1); y = .86 + (l[1] - .86) * t; o = h + (l - h) * ((h[1] - y) / (h[1] - l[1]))
            # At the top the first half runs round the outside and a few squares go through the step. Further down all are even.
            top_, even = np.concatenate([np.linspace(0, .5, half + 1), np.linspace(.5, 1, c - half + 1)[1:-1]]), .25 + (np.arange(c) - half / 2) / c
            b = 2 * np.pi * (top_ + (even - top_) * min(1, r / 4))
            sx = 1 if side == 'R' else -1; z0 = 1 if side == 'R' else -1
            p[g[r]] = o + .14 * np.stack([sx * np.sin(b), 0 * b, z0 * np.cos(b)], 1)
    return p

def dress(b, pose, cut_=False):
    """Jacket and pants on a body in `pose`: nets, rows of points, and where each point is."""
    s = Shape(b, pose, cut_); hem = .725 if cut_ else HEM; up = (0, 1, 0); out = {}
    net = cut.Net(); rows = cut.jacket(net); d = net.done(); rows = {k: np.vectorize(d['new'].get)(v) for k, v in rows.items()}
    p = first_jacket(d, rows, s, d['n']); j = s.j
    rails = [(rows['low'][-1], (0, hem, 0), up), (rows['collar'][0], (0, 1.625, -.005), (0, 1, .12))] + [(rows['sleeve' + k][-1], j['end' + k], j['end' + k] - j['elbow' + k]) for k in 'LR']
    out['jacket'] = (d, rows, relax(d, p, s.jacket, rails), s.jacket)
    net = cut.Net(); rows = cut.pants(net); d = net.done(); rows = {k: np.vectorize(d['new'].get)(v) for k, v in rows.items()}
    p = first_pants(d, rows, s, d['n'])
    rails = [(rows['waist'][0], (0, 1.13 if cut_ else 1.11, 0), up)] + [(rows['leg' + k][-1], j['low' + k], j['low' + k] - j['knee' + k]) for k in 'LR']
    out['pants'] = (d, rows, relax(d, p, s.pants, rails), s.pants)
    return out

def rim(d):
    """Which points lie on an open edge."""
    f = d['faces']; es = np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1); u, n = np.unique(es, axis=0, return_counts=True); on = np.zeros(d['n'], bool); on[u[n == 1].ravel()] = True; return on

def finer(d, p, shape=None):
    """Four squares for every one, without corners, and laid on the same smooth shape again if there is one. Open edges stay where they are, only rounder."""
    d2, table = cut.halve(d); a, e = near(d2); q = p[table].mean(1); f = d2['faces']; es = np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1); u, n = np.unique(es, axis=0, return_counts=True); edge = u[n == 1]
    on = np.zeros(d2['n'], bool); on[edge.ravel()] = True; c = a.tocoo(); pairs = {(min(x, y), max(x, y)) for x, y in edge}
    keep = np.array([not (on[x] or on[y]) or (min(x, y), max(x, y)) in pairs or (on[y] and not on[x]) for x, y in zip(c.row, c.col)]); m = coo_matrix((c.data[keep], (c.row[keep], c.col[keep])), a.shape).tocsr(); m = diags(1 / np.maximum(np.asarray(m.sum(1)).ravel(), 1)) @ m
    for _ in range(3):
        for k in (.5, -.52): q = q + k * (m @ q - q)
    if shape is not None: r = onto(shape, q, None, 2); q[~on] = r[~on]
    return d2, q, table
