# The tools of chest.py. A bone is kept as distances: a box of points, and how far each is from the skin of the bone, less
# than nothing inside. In that form bones grow together, get grooves and an inside, and come out again as one clean net.
# Everything in millimeters, as in the scan: x to the body's left, y to the back, z up.

import ctypes, os, subprocess, tempfile
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree


def library():
    code = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'chest.c'); out = os.path.join(tempfile.gettempdir(), f'chest_{os.getuid()}_{int(os.path.getmtime(code))}.so')
    if not os.path.exists(out): subprocess.run(['cc', '-O3', '-march=native', '-ffast-math', '-fno-finite-math-only', '-shared', '-fPIC', '-o', out + '.new', code, '-lm'], check=True); os.replace(out + '.new', out)
    return ctypes.CDLL(out)


ptr = lambda a, t: a.ctypes.data_as(ctypes.POINTER(t))
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
mix = lambda a, b, k: a + (b - a) * k
def smooth(a, b, x): k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)
def both(a, b, k): h = np.clip(k - np.abs(a - b), 0, None) / k; return np.minimum(a, b) - h * h * k / 4     # grown together
def minus(a, b, k): return -both(-a, b, k)                                                                 # b cut out of a


def read(path):
    v, f = [], []
    for l in open(path):
        if l[:2] == 'v ': v.append([float(x) for x in l.split()[1:4]])
        elif l[:2] == 'f ': q = [int(x.split('/')[0]) - 1 for x in l.split()[1:]]; f += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    return sew(np.array(v), np.array(f))


def sew(v, f, near=.02):
    """Corners at the same spot become one, holes are closed."""
    import bmesh, bpy
    m = bpy.data.meshes.new('x'); m.from_pydata(v.tolist(), [], f.tolist()); b = bmesh.new(); b.from_mesh(m)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=near); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-4)
    open_ = [e for e in b.edges if len(e.link_faces) == 1]
    if open_: bmesh.ops.holes_fill(b, edges=open_, sides=60)
    bmesh.ops.triangulate(b, faces=b.faces); b.verts.index_update()
    left = sum(len(e.link_faces) != 2 for e in b.edges)
    v = np.array([x.co for x in b.verts]); f = np.array([[x.index for x in p.verts] for p in b.faces]); b.free(); bpy.data.meshes.remove(m)
    if np.einsum('ij,ij->', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])) < 0: f = f[:, ::-1]
    return v, f, left


def normals(v, f):
    """Of the corners, each face counted by its angle there; and of the faces."""
    p = v[f]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); n = unit(n); out = np.zeros_like(v)
    for i in range(3):
        a, b = unit(p[:, (i + 1) % 3] - p[:, i]), unit(p[:, (i + 2) % 3] - p[:, i]); w = np.arccos(np.clip((a * b).sum(1), -1, 1))
        for c in range(3): out[:, c] += np.bincount(f[:, i], n[:, c] * w, len(v))
    return unit(out), n


def round_(v, f, m):
    """Every triangle becomes m x m small ones that bulge the way its corners lean, so that nothing has corners any more."""
    if m < 2: return v, f
    N, _ = normals(v, f); P, N = v[f], N[f]
    edge = lambda i, j: (2 * P[:, i] + P[:, j] - ((P[:, j] - P[:, i]) * N[:, i]).sum(1, keepdims=True) * N[:, i]) / 3
    b = {(i, j): edge(i, j) for i in range(3) for j in range(3) if i != j}; E = sum(b.values()) / 6; mid = E + (E - P.mean(1)) / 2
    at = [(i, j) for i in range(m + 1) for j in range(m + 1 - i)]; num = {k: n for n, k in enumerate(at)}; rows = []
    for i, j in at:
        u, w = i / m, j / m; t = 1 - u - w
        rows.append(P[:, 0] * t ** 3 + P[:, 1] * u ** 3 + P[:, 2] * w ** 3 + 3 * (b[0, 1] * t * t * u + b[1, 0] * t * u * u + b[1, 2] * u * u * w + b[2, 1] * u * w * w + b[0, 2] * t * t * w + b[2, 0] * t * w * w) + 6 * mid * t * u * w)
    V = np.stack(rows, 1); F = [(num[i, j], num[i + 1, j], num[i, j + 1]) for i in range(m) for j in range(m - i)] + [(num[i + 1, j], num[i + 1, j + 1], num[i, j + 1]) for i in range(m) for j in range(m - i - 1)]
    F = (np.array(F)[None] + np.arange(len(f))[:, None, None] * len(at)).reshape(-1, 3); V = V.reshape(-1, 3)
    _, first, back = np.unique(np.round(V / .004).astype(np.int64), axis=0, return_index=True, return_inverse=True); F = back.ravel()[F]; V = V[first]
    return V, F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]


class Box:
    """Points in rows, `h` apart. Lists are [z, y, x]."""
    def __init__(self, lo, hi, h, pad=4.):
        self.h = h; self.low = np.asarray(lo, float) - pad; self.n = np.ceil((np.asarray(hi) + pad - self.low) / h).astype(int) + 1

    def distance(self, v, f, band=3.):
        fn = normals(v, f)[1]; vn = normals(v, f)[0]; e = np.sort(f[:, [[0, 1], [1, 2], [2, 0]]], 2).reshape(-1, 2); key = e[:, 0].astype(np.int64) * len(v) + e[:, 1]
        _, back = np.unique(key, return_inverse=True); back = back.ravel(); en = np.stack([np.bincount(back, np.repeat(fn[:, c], 3)) for c in range(3)], 1)[back].reshape(-1, 3, 3)
        side = np.concatenate([fn[:, None], en, vn[f]], 1).astype(np.float32); tri = v[f].astype(np.float32); out = np.empty(self.n[::-1], np.float32)
        C = ctypes; L = library(); L.distance.argtypes = [C.c_int, C.c_void_p, C.c_void_p, C.c_void_p, C.c_void_p, C.c_float, C.c_float, C.c_void_p]
        n, low = self.n.astype(np.int32), self.low.astype(np.float32)
        L.distance(len(f), tri.ctypes.data, side.ctypes.data, n.ctypes.data, low.ctypes.data, self.h, band, out.ctypes.data)
        # Further away it only matters on which side one is: whatever hangs together with the edge of the box is outside.
        far = np.abs(out) >= band; l, _ = ndimage.label(far); out[far] = np.where(l[far] == l[0, 0, 0], band, -band); return out

    def look(self, d, p, order=1): return ndimage.map_coordinates(d, ((p - self.low) / self.h).T[::-1], order=order, mode='nearest')

    def slope(self, d, p, e=.5):
        g = np.stack([self.look(d, p + np.eye(3)[c] * e) - self.look(d, p - np.eye(3)[c] * e) for c in range(3)], 1); return g / (2 * e)

    def points(self, mask):
        """Where the chosen points of the box are."""
        z, y, x = np.nonzero(mask); return self.low + np.stack([x, y, z], 1) * self.h

    def onto(self, d, p, times=3, most=.5):
        """Moves points onto the skin."""
        for _ in range(times):
            g = self.slope(d, p, self.h); s = self.look(d, p)[:, None] * g / ((g * g).sum(1, keepdims=True) + .05); l = np.linalg.norm(s, axis=1, keepdims=True); p = p - s * np.minimum(1, most / (l + 1e-9))
        return p

    def net(self, d):
        L = library(); C = ctypes; L.net.argtypes = [C.c_void_p] * 5; n = self.n.astype(np.int32); d = np.ascontiguousarray(d, np.float32); count = np.zeros(2, np.int64)
        L.net(n.ctypes.data, d.ctypes.data, None, None, count.ctypes.data); v = np.empty((count[0], 3), np.float32); q = np.empty((count[1], 4), np.int32)
        L.net(n.ctypes.data, d.ctypes.data, v.ctypes.data, q.ctypes.data, count.ctypes.data); return self.low + v * self.h, np.concatenate([q[:, :3], q[:, [0, 2, 3]]])


def filled(d, h, r):
    """Cracks and dents narrower than twice `r` are gone."""
    return np.minimum(d, ndimage.gaussian_filter(r - ndimage.distance_transform_edt(d < r).astype(np.float32) * h, 1.5))


def planed(d, h, r):
    """Spikes and ridges thinner than twice `r` are gone."""
    return np.maximum(d, ndimage.gaussian_filter(ndimage.distance_transform_edt(d > -r).astype(np.float32) * h - r, 1.2))


def pieces(v, f, least=None):
    """Without crumbs: only the largest piece, or all that have at least this share of the triangles."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([f[:, :2], f[:, 1:]]); _, l = connected_components(coo_matrix((np.ones(len(e)), e.T), (len(v), len(v))), False); k = l[f[:, 0]]; n = np.bincount(k); keep = n[k] >= (n.max() if least is None else least * len(f))
    f = f[keep]; used, new = np.unique(f, return_inverse=True); return v[used], new.reshape(-1, 3)


def fewer(v, f, worth, limit, least=60):
    """A net with as few triangles as do. `worth`: what it costs on each triangle to be off, `limit`: what one corner may cost."""
    L = library(); C = ctypes; L.fewer.restype = C.c_int; L.fewer.argtypes = [C.c_int, C.c_void_p, C.c_int, C.c_void_p, C.c_void_p, C.c_double, C.c_int]
    a = np.array(v, np.float64, order='C'); t = np.array(f, np.int32, order='C'); w = np.ascontiguousarray(worth, np.float64)
    t = t[:L.fewer(len(a), a.ctypes.data, len(t), t.ctypes.data, w.ctypes.data, limit, least)]; u, i = np.unique(t, return_inverse=True); return a[u], i.reshape(-1, 3)
