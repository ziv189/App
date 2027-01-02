# What art/heart.py needs to work with soft bodies: read a part of the scan, turn nets into distance fields on a grid, join
# fields softly, and get a net back. Everything is in millimeters as you see it from the front: x to the right, y up, z to you.

import os
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra

ORIGIN = np.array([20., -122., 1228.])   # the middle of the chambers in the scan, the same in chest.py


def read(path):
    """Corners and triangles of one part. Corners that lie on each other are one."""
    v, f = [], []
    for l in open(path):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '): f.append([int(x.split('/')[0]) - 1 for x in l.split()[1:4]])
    v = np.array(v) - ORIGIN; v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); f = np.array(f)
    _, one, inv = np.unique(v.round(3), axis=0, return_index=True, return_inverse=True); f = inv.ravel()[f]; v = v[one]
    return v, f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]


class Grid:
    def __init__(self, low, high, step):
        self.low = np.array(low, float); self.h = step; self.n = np.ceil((np.array(high) - self.low) / step).astype(int) + 1
        self.ax = [self.low[i] + step * np.arange(self.n[i]) for i in range(3)]

    def room(self): return np.zeros(self.n, np.float32)
    def xyz(self): return np.meshgrid(*[a.astype(np.float32) for a in self.ax], indexing='ij', sparse=True)
    def to(self, p): return (np.asarray(p) - self.low) / self.h
    def at(self, a, p, order=1): return ndimage.map_coordinates(a, self.to(p).T, order=order, mode='nearest')

    def slope(self, a, p, d=.6):
        """Which way the field grows, length 1."""
        g = np.stack([self.at(a, p + e) - self.at(a, p - e) for e in np.eye(3) * self.h * d], 1); return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)

    def solid(self, v, f, soft=.8):
        """The field of a closed net: how far to its skin, inside negative. Along every line through the grid in z the crossings are counted."""
        q = self.to(v) + [1e-4, 1.3e-4, 0]; cross = np.zeros(self.n + [0, 0, 1], np.int8)
        for t in q[f]:
            a, b, c = t; x0, y0 = np.ceil(t[:, :2].min(0)).astype(int); x1, y1 = np.floor(t[:, :2].max(0)).astype(int)
            if x1 < x0 or y1 < y0: continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1), indexing='ij'); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-12: continue
            s = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; r = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; ok = (s >= 0) & (r >= 0) & (s + r <= 1)
            z = np.ceil(a[2] + s * (b[2] - a[2]) + r * (c[2] - a[2])).astype(int); ok &= (X >= 0) & (Y >= 0) & (X < self.n[0]) & (Y < self.n[1])
            np.add.at(cross, (X[ok], Y[ok], np.clip(z[ok], 0, self.n[2])), 1 if d > 0 else -1)
        full = np.cumsum(cross, 2)[:, :, :-1] != 0
        d = (ndimage.distance_transform_edt(~full) - ndimage.distance_transform_edt(full)).astype(np.float32) * self.h
        return ndimage.gaussian_filter(d, soft / self.h) if soft else d

    def tube(self, p, r, far=14):
        """The field of a pipe along points p with thickness r, each. Only near it, elsewhere it is `far`."""
        p, r = np.asarray(p, float), np.broadcast_to(np.asarray(r, float), len(p)); out = np.full(self.n, far, np.float32)
        for a, b, ra, rb in zip(p[:-1], p[1:], r[:-1], r[1:]):
            m = max(ra, rb) + far; lo = np.clip(np.floor(self.to(np.minimum(a, b) - m)).astype(int), 0, self.n); hi = np.clip(np.ceil(self.to(np.maximum(a, b) + m)).astype(int) + 1, 0, self.n)
            if (hi <= lo).any(): continue
            s = tuple(slice(i, j) for i, j in zip(lo, hi)); X = [self.ax[i][s[i]].reshape([-1 if k == i else 1 for k in range(3)]).astype(np.float32) - a[i] for i in range(3)]; d = b - a
            t = np.clip((X[0] * d[0] + X[1] * d[1] + X[2] * d[2]) / (d @ d + 1e-12), 0, 1); q = np.sqrt((X[0] - t * d[0]) ** 2 + (X[1] - t * d[1]) ** 2 + (X[2] - t * d[2]) ** 2) - (ra + t * (rb - ra))
            out[s] = np.minimum(out[s], q)
        return out

    def noise(self, size, seed, stretch=(1, 1, 1)):
        """Soft lumps about `size` across, mostly between -1 and 1."""
        s = size * np.array(stretch, float); n = np.ceil((self.n - 1) * self.h / s).astype(int) + 4; a = np.random.default_rng(seed).normal(0, .55, n).astype(np.float32); a = ndimage.spline_filter(a, 3, output=np.float32)
        for i in range(3): a = _along(a, self.h / s[i] * np.arange(self.n[i], dtype=np.float32) + 1, i)     # one direction after the other
        return a

    def cells(self, size, seed):
        """Round lumps side by side like fat: 1 in the middle of each, 0 where two of them meet."""
        n = np.ceil((self.n - 1) * self.h / size).astype(int) + 1; rnd = np.random.default_rng(seed); c = self.low + (np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3) + rnd.random((n.prod(), 3))) * size
        return c, cKDTree(c)

    def net(self, a):
        """The skin where the field is 0: one corner in every cell it passes through, then pushed onto it."""
        s = a < 0; c = np.zeros(self.n - 1, np.int8); P = np.zeros((*(self.n - 1), 3), np.float32); k = np.zeros(self.n - 1, np.int8)
        cut = lambda i, lo: tuple(slice(1, None) if (j == i and not lo) else slice(None, -1) if j == i else slice(None) for j in range(3))
        edges = []
        for i in range(3):
            A, B = a[cut(i, True)], a[cut(i, False)]; x = s[cut(i, True)] != s[cut(i, False)]; w = np.argwhere(x); t = A[x] / (A[x] - B[x]); edges.append((w, s[cut(i, True)][x])); u, v = [j for j in range(3) if j != i]
            for du in (0, 1):
                for dv in (0, 1):
                    q = w.copy(); q[:, u] -= du; q[:, v] -= dv; ok = (q >= 0).all(1) & (q < self.n - 1).all(1); pt = w.astype(np.float32); pt[:, i] += t; np.add.at(P, tuple(q[ok].T), pt[ok]); np.add.at(k, tuple(q[ok].T), 1)
        w = np.argwhere(k > 0); num = np.full(self.n - 1, -1); num[tuple(w.T)] = np.arange(len(w)); p = P[tuple(w.T)] / k[tuple(w.T)][:, None]; quads = []
        for i, (e, inside) in enumerate(edges):
            u, v = [(1, 2), (2, 0), (0, 1)][i]; ok = (e[:, u] > 0) & (e[:, v] > 0) & (e < self.n - 1).all(1); e, inside = e[ok], inside[ok]; U, V = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]
            q = np.stack([num[tuple((e - U - V).T)], num[tuple((e - V).T)], num[tuple(e.T)], num[tuple((e - U).T)]], 1); q[~inside] = q[~inside][:, ::-1]; quads.append(q)
        q = np.concatenate(quads); p = self.low + p * self.h
        for _ in range(3):
            g = np.stack([self.at(a, p + e) - self.at(a, p - e) for e in np.eye(3) * self.h * .5], 1) / self.h; p = p - np.clip(self.at(a, p) / np.maximum((g ** 2).sum(1), .05), -self.h * .5, self.h * .5)[:, None] * g
        return p, np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def _along(a, t, axis):
    """Cubic steps along one direction."""
    i = np.floor(t).astype(int); f = (t - i).astype(np.float32); w = [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f ** 2 + 4) / 6, (-3 * f ** 3 + 3 * f ** 2 + 3 * f + 1) / 6, f ** 3 / 6]; a = np.moveaxis(a, axis, -1)
    return np.moveaxis(sum(a[..., np.clip(i + k - 1, 0, a.shape[-1] - 1)] * w[k] for k in range(4)), -1, axis)


def join(a, b, k):
    """Both in one, and where they meet a soft fillet of about k."""
    h = np.clip(k - np.abs(a - b), 0, None) / k if np.isscalar(k) else np.clip(k - np.abs(a - b), 0, None) / np.maximum(k, 1e-3); return np.minimum(a, b) - h * h * h * k / 6


def finer(v, f):
    """Every triangle becomes four."""
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1); u, i = np.unique(e, axis=0, return_inverse=True); a, b, c = len(v) + i.ravel().reshape(3, -1); x, y, z = f.T
    return np.concatenate([v, v[u].mean(1)]), np.concatenate([np.stack(t, 1) for t in ((x, a, c), (a, y, b), (c, b, z), (a, b, c))])


def line(v, f, step=1.):
    """The middle line of a pipe-like part, branches too: rings of corners equally far from one end. Gives (points, thickness, links)."""
    while len(f) < 3e5 and np.percentile(np.linalg.norm(v[f[:, 0]] - v[f[:, 1]], axis=1), 97) > step * .45: v, f = finer(v, f)
    n = len(v); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); w = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1); g = coo_matrix((w, e.T), (n, n)).tocsr(); g = g.maximum(g.T)
    d = dijkstra(g, indices=0); far = int(np.argmax(np.where(np.isfinite(d), d, -1))); d = dijkstra(g, indices=far); ring = np.floor(d / step).astype(int); same = ring[e[:, 0]] == ring[e[:, 1]]
    k, l = connected_components(coo_matrix((np.ones(same.sum()), e[same].T), (n, n))); m = np.bincount(l, minlength=k); P = np.stack([np.bincount(l, v[:, i], k) for i in range(3)], 1) / m[:, None]
    r = np.bincount(l, np.linalg.norm(v - P[l], axis=1), k) / m; L = np.unique(np.sort(l[e[~same]], axis=1), axis=0); return P, r, L, m
