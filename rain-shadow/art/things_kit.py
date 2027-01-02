# Tools to model what people built, in Blender, without a window. art/things_*.py use them, one file for each kind of thing.
#
# In here x is to the right, y is ahead and z is up, in meters. A model stands on z = 0 and looks along y. In the game it is
# put down with stand() (src/view/things/pile.js), so that ahead is where the thing faces.
#
# A Model collects pieces. Every piece is made of one sheet of the stack (art/things_textures.py), and every corner knows
# where on that sheet it lies, its color, how worn its paint is, and how much it glows. At the end Blender lets snow settle
# on it, works out how dark its corners are, and it is written down for the game.

import math, os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector, noise as mnoise
from mathutils.bvhtree import BVHTree
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

SHEETS = ['wood', 'boards', 'bark', 'zinc', 'paint', 'slide', 'plastic', 'tin', 'weave', 'stone', 'snow', 'bits']
# Meters that one sheet covers: the same list as in src/view/things/pile.js.
SIZE = dict(wood=1, boards=1.35, bark=.9, zinc=.9, paint=1.1, slide=1.5, plastic=1.3, tin=1.25, weave=.6, stone=1.1, snow=1.2, bits=1)
BLACK, GRAY, RED = (.014, .016, .019), (.16, .17, .18), (.30, .020, .013)
_r = np.random.default_rng(7)
def seed(n):
    global _r
    _r = np.random.default_rng(n); random.seed(n)
luck = lambda a=0., b=1.: float(_r.uniform(a, b))
unit = lambda v: np.asarray(v, float) / max(1e-12, np.linalg.norm(v))


# ------------------------------------------------------------------------------------------ places
def at(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    """A place: shifted, and turned by so many degrees around x, then y, then z."""
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rz), 4, 'Z') @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X')
    return np.array(m) @ np.diag([s, s, s, 1.])


def along(a, b, up=(0, 0, 1)):
    """A place in the middle between two points. Its x runs from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float); x = unit(b - a); up = np.asarray(up, float)
    if abs(x @ up) > .999: up = np.array([0, 1., 0])
    y = unit(np.cross(up, x)); z = np.cross(x, y); m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, (a + b) / 2; return m


# ------------------------------------------------------------------------------------------ outlines
def rounded(w, h, r=.004, n=1):
    """A rectangle with its corners taken off: points and the way each of them faces. One step is enough for a small edge."""
    r = min(r, w * .49, h * .49); pts, nrm = [], []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 90), (w / 2 - r, -h / 2 + r, 0), (-w / 2 + r, -h / 2 + r, -90), (-w / 2 + r, h / 2 - r, -180)):
        for k in range(n + 1):
            a = math.radians(a0 - 90 * k / n); pts.append((cx + r * math.cos(a), cy + r * math.sin(a))); nrm.append((math.cos(a), math.sin(a)))
    return np.array(pts), np.array(nrm)


def circle(r, n=8, turn=0):
    a = math.pi / 2 - (np.arange(n) + turn) / n * 2 * math.pi; d = np.stack([np.cos(a), np.sin(a)], -1); return d * r, d


def outline(points):
    """Any outline with sharp corners, going round like a clock."""
    p = np.asarray(points, float); q = np.roll(p, -1, 0); d = q - p; n = np.stack([-d[:, 1], d[:, 0]], -1); n /= np.linalg.norm(n, axis=1, keepdims=True)
    return np.stack([p, q], 1).reshape(-1, 2), np.repeat(n, 2, 0)


# ------------------------------------------------------------------------------------------ a model
class Model:
    def __init__(self, name):
        self.name, self.rows = name, []

    def add(self, P, N, UV, T, sheet, tint=(1, 1, 1), wear=0., glow=0., M=None, flag='', meters=True):
        """Corners, the way they face, where they lie on the sheet in meters, and triangles."""
        P, N, UV, T = np.asarray(P, float).reshape(-1, 3), np.asarray(N, float).reshape(-1, 3), np.asarray(UV, float).reshape(-1, 2), np.asarray(T, np.int64).reshape(-1, 3)
        if M is not None:
            P = P @ M[:3, :3].T + M[:3, 3]; N = N @ np.linalg.inv(M[:3, :3])
        N = N / np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True))
        # Every triangle is seen from the side it is lit on.
        g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); big = np.linalg.norm(g, axis=1) > 1e-10; T, g = T[big], g[big]
        back = (g * N[T].sum(1)).sum(1) < 0; T = np.where(back[:, None], T[:, ::-1], T)
        k = len(P); full = lambda v, w: np.broadcast_to(np.asarray(v, float), (k, w)).copy() if w > 1 else np.broadcast_to(np.asarray(v, float), (k,)).copy()
        self.rows.append(dict(P=P, N=N, UV=UV / (SIZE[sheet] if meters else 1), T=T, sheet=sheet, flag=flag, tint=full(tint, 3), wear=full(wear, 1), glow=full(glow, 1), ao=np.ones(k)))
        return self.rows[-1]

    def repaint(self, row, pick, tint):
        """Gives another color to those triangles of a row whose middle pick(middles) chooses, with a sharp edge."""
        T = row['T']; on = pick(row['P'][T].mean(1)); row['T'] = T[~on]; q = {k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in row.items()}
        q['T'] = T[on]; q['tint'] = np.broadcast_to(np.asarray(tint, float), q['tint'].shape).copy(); self.rows.append(q)
        for r in (row, q):  # only the corners that are still used
            used, back = np.unique(r['T'], return_inverse=True); r['T'] = back.reshape(-1, 3)
            for k in ('P', 'N', 'UV', 'tint', 'wear', 'glow', 'ao'): r[k] = r[k][used]

    def put(self, other, M=None, tint=None):
        """Another model as a part of this one."""
        for r in other.rows:
            q = {k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in r.items()}
            if M is not None:
                q['P'] = q['P'] @ M[:3, :3].T + M[:3, 3]; n = q['N'] @ np.linalg.inv(M[:3, :3]); q['N'] = n / np.linalg.norm(n, axis=1, keepdims=True)
                if np.linalg.det(M[:3, :3]) < 0: q['T'] = q['T'][:, ::-1]
            if tint is not None: q['tint'] = q['tint'] * tint
            self.rows.append(q)
        return self

    # -------------------------------------------------------------------------------- shapes
    def sweep(self, shape, path, sheet, scale=None, caps=(True, True), closed=True, up=(0, 0, 1), cut=0., v0=None, u0=None, twist=None, **look):
        """An outline pulled along points. `cut` takes the edge off both ends. u runs along, v around."""
        pts, nrm = shape; path = np.asarray(path, float); m, k = len(path), len(pts); scale = np.ones(m) if scale is None else np.broadcast_to(scale, (m,)).astype(float)
        d = np.diff(path, axis=0); d /= np.maximum(1e-12, np.linalg.norm(d, axis=1, keepdims=True)); t = np.concatenate([d[:1], d[:-1] + d[1:], d[-1:]]); t /= np.maximum(1e-12, np.linalg.norm(t, axis=1, keepdims=True))
        up = np.asarray(up, float); up = np.array([0, 1., 0]) if abs(d[0] @ up) > .98 else up
        X = np.zeros((m, 3)); x = unit(np.cross(d[0], up))
        for i in range(m): x = unit(x - t[i] * (x @ t[i])); X[i] = x
        Y = np.cross(X, t)
        if twist is not None:
            c, s = np.cos(twist)[:, None], np.sin(twist)[:, None]; X, Y = X * c + Y * s, Y * c - X * s
        fit = np.ones(m); fit[1:-1] = 1 / np.maximum(.35, (d[:-1] * t[1:-1]).sum(1))
        ring = lambda p, i, s, f=1: path[i] + X[i] * p[:, :1] * s * f + Y[i] * p[:, 1:] * s * f
        long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); u0 = luck(0, 5) if u0 is None else u0; v0 = luck(0, 5) if v0 is None else v0
        q = np.concatenate([pts, pts[:1]]) if closed else pts; qn = np.concatenate([nrm, nrm[:1]]) if closed else nrm; n = len(q); v = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
        P, N, UV, T = [], [], [], []; base = 0; ends = path.copy()
        if cut > 0:
            if caps[0]: path = path.copy(); path[0] = path[0] + d[0] * cut
            if caps[1]: path = path.copy(); path[-1] = path[-1] - d[-1] * cut
        for i in range(m):
            P.append(ring(q, i, scale[i], fit[i])); N.append(X[i] * qn[:, :1] + Y[i] * qn[:, 1:]); UV.append(np.stack([np.full(n, u0 + long[i]), v0 + v * (scale[i] if m < 3 else 1)], -1))
        a = (np.arange(m - 1)[:, None] * n + np.arange(n - 1)[None]).ravel(); T.append(np.concatenate([np.stack([a, a + 1, a + n], -1), np.stack([a + 1, a + n + 1, a + n], -1)])); base = m * n
        if closed:
            for e, (i, on) in enumerate(((0, caps[0]), (m - 1, caps[1]))):
                if not on: continue
                way = -t[i] if e == 0 else t[i]
                small = pts if cut <= 0 else pts - np.sign(pts) * np.minimum(cut, np.abs(pts) * .9); flat = (ends[i] + X[i] * small[:, :1] * scale[i] + Y[i] * small[:, 1:] * scale[i])
                if cut > 0:  # the edge that was taken off: from the side to the end, lit like a round one
                    P.append(ring(q, i, scale[i])); N.append(X[i] * qn[:, :1] + Y[i] * qn[:, 1:]); w = UV[i]; UV.append(w); f2 = np.concatenate([flat, flat[:1]]); P.append(f2); N.append(np.broadcast_to(way, f2.shape)); UV.append(w + [[cut * (1 if e else -1), 0]])
                    b = base + np.arange(n - 1); T.append(np.concatenate([np.stack([b, b + 1, b + n], -1), np.stack([b + 1, b + n + 1, b + n], -1)])); base += 2 * n
                P.append(flat); N.append(np.broadcast_to(way, flat.shape)); UV.append(small * scale[i] + [u0, v0]); tri = _fill(small); T.append(tri + base); base += len(flat)
        return self.add(np.concatenate(P), np.concatenate(N), np.concatenate(UV), np.concatenate(T), sheet, **look)

    def box(self, M, size, sheet, edge=.004, cuts=1, skip='', warp=0., **look):
        """A box around the middle of M: its length along x, the grain too. `skip` leaves out ends: '<' at the back, '>' in front."""
        lx, ly, lz = size; x = np.linspace(-lx / 2, lx / 2, cuts + 1); p = np.stack([x, np.zeros_like(x), np.zeros_like(x)], -1)
        if warp:
            k = np.linspace(-1, 1, cuts + 1); p[:, 1] += warp * luck(-1, 1) * k * k + warp * .5 * luck(-1, 1) * k; p[:, 2] += warp * luck(-1, 1) * k * k
        if edge <= 0:  # thin things: four flat sides, and ends only where they are wanted
            a, b = ly / 2, lz / 2; return self.sweep(outline([(-a, b), (a, b), (a, -b), (-a, -b)]), p, sheet, caps=('<' not in skip, '>' not in skip), M=M, **look)
        edge = min(edge, lx * .3, ly * .4, lz * .4)
        return self.sweep(rounded(ly, lz, edge), p, sheet, caps=('<' not in skip, '>' not in skip), cut=edge, M=M, **look)

    def beam(self, a, b, w, h, sheet, up=(0, 0, 1), edge=.004, cuts=1, **look):
        """The same from one point to another."""
        return self.box(along(a, b, up), (float(np.linalg.norm(np.subtract(b, a))), w, h), sheet, edge, cuts, **look)

    def tube(self, path, r, sheet, n=10, scale=None, caps=(True, True), cut=0., **look):
        return self.sweep(circle(r, n), path, sheet, scale=scale, caps=caps, cut=cut, **look)

    def turned(self, M, profile, sheet, n=16, smooth=35, **look):
        """Turned on a lathe around z: points of (radius, height) from below to above, or round the whole section."""
        p = np.asarray(profile, float); d = np.diff(p, axis=0); l = np.maximum(1e-9, np.linalg.norm(d, axis=1, keepdims=True)); nn = np.stack([d[:, 1], -d[:, 0]], -1) / l
        P, N, UV, T = [], [], [], []; a = np.arange(n + 1) / n * 2 * math.pi; ca, sa = np.cos(a), np.sin(a); long = np.concatenate([[0], np.cumsum(l[:, 0])]); base = 0; u0, v0 = luck(0, 5), luck(0, 5); soft = math.cos(math.radians(smooth)); R = max(.01, p[:, 0].max())
        for i in range(len(d)):
            n0 = unit(nn[i - 1] + nn[i]) if i and nn[i - 1] @ nn[i] > soft else nn[i]; n1 = unit(nn[i] + nn[i + 1]) if i + 1 < len(d) and nn[i] @ nn[i + 1] > soft else nn[i]
            for (r, z), w, s in ((p[i], n0, long[i]), (p[i + 1], n1, long[i + 1])):
                P.append(np.stack([ca * r, sa * r, np.full(n + 1, z)], -1)); N.append(np.stack([ca * w[0], sa * w[0], np.full(n + 1, w[1])], -1)); UV.append(np.stack([u0 + a * R, np.full(n + 1, v0 + s)], -1))
            b = base + np.arange(n); T.append(np.concatenate([np.stack([b, b + 1, b + n + 1], -1), np.stack([b + 1, b + n + 2, b + n + 1], -1)])); base += 2 * (n + 1)
        return self.add(np.concatenate(P), np.concatenate(N), np.concatenate(UV), np.concatenate(T), sheet, M=M, **look)

    def net(self, G, sheet, M=None, uv=None, both=False, **look):
        """A bent sheet through rows and columns of points."""
        G = np.asarray(G, float); r, c = G.shape[:2]; dx = np.gradient(G, axis=1); dy = np.gradient(G, axis=0); N = np.cross(dx, dy)
        if uv is None:
            u = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=-1), 1)], 1); v = np.concatenate([np.zeros((1, c)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=-1), 0)], 0); uv = np.stack([u + luck(0, 3), v + luck(0, 3)], -1)
        a = (np.arange(r - 1)[:, None] * c + np.arange(c - 1)[None]).ravel(); T = np.concatenate([np.stack([a, a + 1, a + c], -1), np.stack([a + 1, a + c + 1, a + c], -1)])
        out = self.add(G, N, uv, T, sheet, M=M, **look)
        if both: self.add(G, -N, uv, T, sheet, M=M, **look)
        return out

    def bolt(self, p, n, r=.012, h=None, sheet='zinc', washer=False, **look):
        """A hexagonal head, facing n."""
        h = h or r * .75; z = unit(n); x = unit(np.cross(z, [0, 0, 1.] if abs(z[2]) < .9 else [1., 0, 0])); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = x, np.cross(z, x), z, p; M = M @ at(rz=luck(0, 60))
        look = {'tint': (.8, .8, .8), **look}; s = .0
        if washer: self.turned(M, [(r * 1.5, 0), (r * 1.5, r * .18), (r * 1.0, r * .18)], sheet, 10, **look); s = r * .15
        return self.turned(M, [(r, s), (r, s + h * .85), (0, s + h * 1.08)], sheet, 6, smooth=10, **look)

    def tile(self, M, w, h, spot, pad=2, **look):
        """A flat picture from the sheet of small parts, w wide and h high, lying in x and z and facing -y."""
        u0, v0, u1, v1 = bit(spot, pad); x, z = w / 2, h / 2
        return self.add([(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z)], [(0, -1, 0)] * 4, [(u0, v1), (u1, v1), (u1, v0), (u0, v0)], [(0, 1, 2), (0, 2, 3)], 'bits', M=M, meters=False, **look)

    def disc(self, M, r, spot, n=10, pad=3, **look):
        """The same, round, in x and y and facing z: the end of a log."""
        u0, v0, u1, v1 = bit(spot, pad); a = np.arange(n) / n * 2 * math.pi; c, s = np.cos(a), np.sin(a)
        return self.add(np.stack([c * r, s * r, c * 0], -1), [(0, 0, 1)] * n, np.stack([(u0 + u1) / 2 + c * (u1 - u0) / 2, (v0 + v1) / 2 - s * (v1 - v0) / 2], -1), [(0, i, i + 1) for i in range(1, n - 1)], 'bits', M=M, meters=False, **look)

    def board(self, M, l, w, t=.028, cuts=2, sheet='wood', edge=.005, ends='<>', warp=.0, **look):
        """One board of a wall: along x, w high, its face looks along +y. What nobody sees, its back, is left out."""
        h = w / 2; p = np.array([(h, 0), (h, t - edge), (h - edge, t), (-h + edge, t), (-h, t - edge), (-h, 0)]); n = np.array([(1, 0), (1, 0), (0, 1), (0, 1), (-1, 0), (-1, 0)], float); x = np.linspace(-l / 2, l / 2, cuts + 1); b = warp * luck(-1, 1) * (np.linspace(-1, 1, cuts + 1) ** 2); P, N, UV, T = [], [], [], []; u0, v0 = luck(0, 5), luck(0, 5); v = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        for i, xx in enumerate(x): P += [(xx, q[1] + b[i], q[0]) for q in p]; N += [(0, q[1], q[0]) for q in n]; UV += [(u0 + xx, v0 + vv) for vv in v]
        k = len(p); T = [q for i in range(cuts) for j in range(k - 1) for q in ((i * k + j, i * k + j + 1, (i + 1) * k + j), (i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j))]
        for e, s in (('<', 0), ('>', cuts)):
            if e in ends: o = len(P); P += [P[s * k + j] for j in range(k)]; N += [(-1 if s == 0 else 1, 0, 0)] * k; UV += [(u0 + q[1], v0 + q[0]) for q in p]; T += [(o, o + j, o + j + 1) for j in range(1, k - 1)]
        return self.add(P, N, UV, T, sheet, M=M, **look)

    def stone(self, M, size, n=2, rough=.16, sheet='stone', **look):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=n, radius=.5); o = Vector((luck(0, 99), luck(0, 99), luck(0, 99)))
        for v in bm.verts:
            c = v.co.copy(); m = max(abs(c.x), abs(c.y), abs(c.z)) * 2; c = c.lerp(c / m, .5)  # between a ball and a block
            v.co = c * (1 + rough * (mnoise.noise(c * 2.3 + o) * 1.1 + mnoise.noise(c * 5.1 + o) * .5))
        return self.solid(bm, sheet, M=M @ np.diag([*size, 1.]), **look)

    def solid(self, source, sheet, M=None, sharp=None, **look):
        """Whatever Blender made: a bmesh or an object with everything applied. Every side gets the sheet from its own direction."""
        if isinstance(source, bmesh.types.BMesh): me = bpy.data.meshes.new('t'); source.to_mesh(me); source.free()
        else: me = bpy.data.meshes.new_from_object(source.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        if sharp is None: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        else: me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(sharp))
        me.calc_loop_triangles(); k = len(me.loops); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); vi = np.empty(k, np.int32); me.loops.foreach_get('vertex_index', vi)
        no = np.empty(k * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', T); T = T.reshape(-1, 3); P = co[vi]
        bpy.data.meshes.remove(me)
        if M is not None: P = P @ M[:3, :3].T + M[:3, 3]; no = no @ np.linalg.inv(M[:3, :3]); no /= np.linalg.norm(no, axis=1, keepdims=True)
        g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); side = np.abs(g).argmax(1); off = _r.uniform(0, 5, 2)
        flat = P[T]; uv = np.where((side == 0)[:, None, None], flat[..., [1, 2]], np.where((side == 1)[:, None, None], flat[..., [0, 2]], flat[..., [0, 1]])) + off
        P, N, UV = flat.reshape(-1, 3), no[T].reshape(-1, 3), uv.reshape(-1, 2)
        return self.add(*_weld(P, N, UV), sheet, **look)

    def icicles(self, a, b, every=.09, long=(.06, .42), thick=.012, skip=.25, **look):
        """Along the edge from a to b, in groups, some long and most of them short."""
        a, b = np.asarray(a, float), np.asarray(b, float); n = int(np.linalg.norm(b - a) / every); wave = luck(0, 9)
        for i in range(n):
            if luck() < skip: continue
            p = a + (b - a) * ((i + luck(.1, .9)) / n); l = long[0] + (long[1] - long[0]) * max(0, .5 + .5 * math.sin(i * .55 + wave)) * luck(.25, 1) ** 1.6; r = thick * luck(.7, 1.3) * (.6 + l * 1.6)
            z = np.array([0, .18, .55, 1]) * l; rr = np.array([1.5, .9, .5, .05]) * r * (1 + np.array([0, .12, -.12, 0]) * luck(-1, 1)); path = np.stack([np.linspace(0, luck(-.012, .012), 4), np.linspace(0, luck(-.012, .012), 4), .01 - z], -1) + p
            u0, v0, u1, v1 = bit('ice', 8); q = self.sweep(circle(1, 5), path, 'bits', scale=rr, caps=(False, False), **{'tint': (.86, .93, 1), 'flag': 'ice', **look}); q['UV'] = np.stack([u0 + (q['UV'][:, 0] * .7 % 1) * .3 * (u1 - u0) + .3 * (u1 - u0) * (q['P'][:, 2] - q['P'][:, 2].min()) / max(l, .01), v0 + (q['UV'][:, 1] * 3 % 1) * (v1 - v0) * .5], -1)

    # -------------------------------------------------------------------------------- snow
    def triangles(self, without=('snow',)):
        rows = [r for r in self.rows if r['sheet'] not in without and r['flag'] != 'bare']; P = np.concatenate([r['P'] for r in rows]); base = np.cumsum([0] + [len(r['P']) for r in rows[:-1]]); return P, np.concatenate([r['T'] + b for r, b in zip(rows, base)])

    def snow(self, deep=.2, step=.03, least=.02, slope=50, above=.06, box=None, faces=1500, lump=.12, hang=.3, lean=(0, 0), keep=None, **look):
        """
        Lets snow settle on everything that is flat enough. It lies `deep`, less near an edge, where it rounds off and hangs
        over a little, and less on what is narrow. `box` is (x0, x1, y0, y1), `above` the lowest place it lies on. `lean`
        pushes it to one side, as the wind does. `keep(x, y, z)` may refuse places.
        """
        P, T = self.triangles(); tree = BVHTree.FromPolygons(P.tolist(), T.tolist()); lo, hi = P.min(0), P.max(0); pad = deep * .6 + step * 3
        x0, x1, y0, y1 = box or (lo[0] - pad, hi[0] + pad, lo[1] - pad, hi[1] + pad); X, Y = np.arange(x0, x1, step), np.arange(y0, y1, step); H = np.full((len(Y), len(X)), -9.); W = np.zeros_like(H); top = hi[2] + 1; down = Vector((0, 0, -1)); flat = math.cos(math.radians(slope))
        for j, y in enumerate(Y):
            for i, x in enumerate(X):
                c, n, _, _ = tree.ray_cast(Vector((x, y, top)), down)
                if c is not None: H[j, i] = c.z; W[j, i] = abs(n.z)
        on = (W > flat) & (H > above)
        if keep is not None: on &= np.array([[bool(on[j, i]) and keep(x, y, H[j, i]) for i, x in enumerate(X)] for j, y in enumerate(Y)])
        if not on.any(): return None
        jump = step * 1.25 + least  # a step down that snow does not bridge
        wob = np.array([[mnoise.noise(Vector((x * 1.9, y * 1.9, 3.1))) + .5 * mnoise.noise(Vector((x * 5.3, y * 5.3, 8.1))) for x in X] for y in Y])
        # Every level gets a cushion of its own: a deck, the arm above it, the roof above that.
        num = -np.ones(on.shape, np.int64); num[on] = np.arange(on.sum()); pairs = []; J, I = on.shape
        for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1)):
            p = (slice(0, J - dj), slice(max(0, -di), I - max(0, di))); q = (slice(dj, J), slice(max(0, di), I - max(0, -di))); ok = on[p] & on[q] & (np.abs(H[p] - H[q]) < jump); pairs.append(np.stack([num[p][ok], num[q][ok]]))
        pairs = np.concatenate(pairs, 1); count, part = connected_components(coo_matrix((np.ones(pairs.shape[1]), pairs), shape=(on.sum(),) * 2), directed=False); level = -np.ones(on.shape, np.int64); level[on] = part; V, F = [], []; n = max(1, int(round(deep * hang / step)))
        for c in np.flatnonzero(np.bincount(part) >= 6):
            jj, ii = np.nonzero(level == c); win = (slice(max(0, jj.min() - n - 2), jj.max() + n + 3), slice(max(0, ii.min() - n - 2), ii.max() + n + 3)); on_, H_, W_ = level[win] == c, H[win], W[win]
            dist, (jn, in_) = nd.distance_transform_edt(~on_, return_indices=True); Hn = H_[jn, in_]; wall = ~on_ & (H_ > Hn + jump); d = nd.distance_transform_edt(np.pad(on_ | wall, 1))[1:-1, 1:-1] * step - step * .5; d[~on_] = 0
            if d.max() < step * 1.3: continue  # too narrow for this grid: see cap()
            far = nd.maximum_filter(d, size=2 * int(deep / step) + 1); t = np.minimum(deep, far * 1.15 + least * .6) * (1 + lump * wob[win] * 1.6); k = np.clip(d / np.maximum(t * .9, 1e-3), 0, 1); rise = np.maximum(t * np.sqrt(1 - (1 - k) ** 2), least * .5) * np.clip(W_, .6, 1)
            # Over the edge it goes on for a little, hanging down.
            rim = ~on_ & ~wall & (dist <= n) & (H_ < Hn - jump * .6); share = np.clip(1 - dist / (n + .5), 0, 1); low = np.where(on_, H_ - .012, Hn - .012 - deep * .22 * (1 - share)); high = np.where(on_, H_ + rise, Hn + t[jn, in_] * .34 * share); full = on_ | rim; high = np.maximum(high, low + step * .9)
            w = nd.gaussian_filter(full.astype(float), .8); high = np.where(full, low + np.maximum(step * .8, nd.gaussian_filter(np.where(full, high - low, 0), .8) / np.maximum(w, 1e-3)), 0)
            v, f = _block(X[win[1]], Y[win[0]], low, high, full, step); F += [[i + sum(map(len, V)) for i in q] for q in f]; V.append(v)
        if not V: return None
        me = bpy.data.meshes.new('b'); me.from_pydata(np.concatenate(V).tolist(), [], F); me.update(); o = bpy.data.objects.new('b', me); bpy.context.scene.collection.objects.link(o)
        m = o.modifiers.new('a', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = step * .8; m.use_smooth_shade = True
        m = o.modifiers.new('b', 'SMOOTH'); m.factor = .5; m.iterations = 9
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
        # What nobody sees: the side it lies on.
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me); bm.normal_update(); gone = []
        for f in bm.faces:
            c = f.calc_center_median(); i, j = int(round((c.x - x0) / step)), int(round((c.y - y0) / step)); i, j = min(max(i, 0), len(X) - 1), min(max(j, 0), len(Y) - 1)
            if f.normal.z < -.2 and on[j, i] and c.z < H[j, i] + step * 1.2: gone.append(f)
        bmesh.ops.delete(bm, geom=gone, context='FACES'); me = bpy.data.meshes.new('s'); bm.to_mesh(me); have = len(bm.faces) * 2; bm.free(); o = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(o)
        if have > faces: m = o.modifiers.new('c', 'DECIMATE'); m.ratio = faces / have
        out = self.solid(o, 'snow', **look); bpy.data.objects.remove(o); return out

    def cap(self, path, r, deep=.03, **look):
        """The ridge of snow that stays on top of a pipe or a rail."""
        return self.plaster(path, r, way=(0, 0, 1), **{'deep': deep, 'wide': 70, 'cols': 4, 'hold': .25, **look})

    def plaster(self, path, r, way=(-1, 0, 0), deep=.022, wide=62, rows=None, cols=6, hold=-.12, seedy=0., **look):
        """Snow the wind has blown against one side of something round: patches that thin out at their edges."""
        path = np.asarray(path, float); long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); rows = rows or max(4, int(long[-1] / .11)); s = np.linspace(0, long[-1], rows + 1); p = np.stack([np.interp(s, long, path[:, i]) for i in range(3)], -1); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
        r = np.interp(s, long, np.broadcast_to(r, len(long))); w = np.asarray(way, float); z = luck(0, 99) + seedy; G = np.zeros((rows + 1, cols + 1, 3))
        for i in range(rows + 1):
            f = unit(w - d[i] * (w @ d[i])); g = np.cross(d[i], f)
            for j in range(cols + 1):
                a = math.radians((j / cols * 2 - 1) * wide); b = mnoise.noise(Vector((s[i] * 2.1, a * .8, z))) + .6 * mnoise.noise(Vector((s[i] * 6.3, a * 2, z))); t = deep * (math.cos(a * 90 / wide) * 1.35 - .42 + b * 1.5 + hold) * min(1, (1 - abs(2 * i / rows - 1)) * 6)
                G[i, j] = p[i] + (f * math.cos(a) + g * math.sin(a)) * (r[i] + min(deep * 1.5, t))
        return self.net(G, 'snow', **look)

    def drift(self, r=.16, wide=.7, high=.13, M=None, way=(1, 0), rings=5, n=14, **look):
        """The little bank around the foot of something, longer away from the wind. In the game it lies on the real ground ('drape')."""
        w = math.atan2(way[1], way[0]); z = luck(0, 99); G = []
        for i in range(rings + 1):
            k = i / rings; row = []
            for j in range(n + 1):
                a = j / n * 2 * math.pi; lee = .5 + .5 * math.cos(a - w); far = r * .8 + (wide * (.55 + .75 * lee ** 2) * (1 + .25 * mnoise.noise(Vector((math.cos(a) * 1.3, math.sin(a) * 1.3, z))))) * k
                h = high * (.55 + .6 * lee) * (1 - k) ** 1.7 * (1 + .5 * mnoise.noise(Vector((math.cos(a) * 2 + k, math.sin(a) * 2, z + 4)))) - .035 * k ** 2 - .004; row.append((math.cos(a) * far, math.sin(a) * far, h))
            G.append(row)
        return self.net(np.array(G)[::-1], 'snow', M=M, flag='drape', **look)  # from outside to inside, so that it is seen from above

    # -------------------------------------------------------------------------------- finish
    def mesh(self, name=None, strong=True):
        """All of it as one object in Blender, with a material for each sheet."""
        names = sorted({(r['sheet'], r['flag']) for r in self.rows}); P = np.concatenate([r['P'] for r in self.rows]); base = np.cumsum([0] + [len(r['P']) for r in self.rows[:-1]]); T = np.concatenate([r['T'] + b for r, b in zip(self.rows, base)]); mat = np.concatenate([np.full(len(r['T']), names.index((r['sheet'], r['flag'])), np.int32) for r in self.rows])
        me = bpy.data.meshes.new(name or self.name); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.loops.add(T.size); me.loops.foreach_set('vertex_index', T.astype(np.int32).ravel()); me.polygons.add(len(T)); me.polygons.foreach_set('loop_start', np.arange(0, T.size, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(T), 3, np.int32)); me.polygons.foreach_set('material_index', mat); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool)); me.update()
        f = T.ravel(); cat = lambda k: np.concatenate([r[k] for r in self.rows])[f]
        uv = me.uv_layers.new(name='uv'); u = cat('UV'); uv.uv.foreach_set('vector', np.stack([u[:, 0], 1 - u[:, 1]], -1).astype(np.float32).ravel())  # the writer turns pictures over
        uv = me.uv_layers.new(name='more'); uv.uv.foreach_set('vector', np.stack([cat('wear'), cat('glow')], -1).astype(np.float32).ravel())
        c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.concatenate([np.sqrt(np.clip(cat('tint'), 0, 1)), cat('ao')[:, None]], -1).astype(np.float32).ravel()); me.color_attributes.active_color = c; me.normals_split_custom_set(cat('N').astype(np.float32).tolist())
        for s, flag in names: me.materials.append(bpy.data.materials.get(f'{s}|{flag}') or bpy.data.materials.new(f'{s}|{flag}'))
        o = bpy.data.objects.new(name or self.name, me); bpy.context.scene.collection.objects.link(o); return o

    def shade(self, far=1.0, samples=96, ground=True, dark=.0, soft=.85, low=0.):
        """
        How much light from the sky and from the snow around it gets to every corner, compared with a place where nothing is in
        the way. Cycles works it out, with light that bounces. `ground` is False for what hangs in the air.
        """
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.device = 'CPU'; sc.cycles.max_bounces = 4; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
        w = bpy.data.worlds.get('white') or bpy.data.worlds.new('white'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1; o = self.mesh('ao'); hide = []
        for i, slot in enumerate(o.material_slots): slot.link = 'OBJECT'; slot.material = _chalk(.8 if o.data.materials[i].name.startswith('snow') else .22)
        for q in sc.objects:
            if q != o and not q.hide_render: q.hide_render = True; hide.append(q)
        SNOW = .72  # as bright as the snow around it is, next to the sky
        if ground: bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, low)); g = bpy.context.object; g.data.materials.append(_chalk(SNOW))
        # Corners often lie under the next board, where it is dark. So the light is measured a little inside of every triangle.
        P = np.concatenate([r['P'] for r in self.rows]); N = np.concatenate([r['N'] for r in self.rows]); base = np.cumsum([0] + [len(r['P']) for r in self.rows[:-1]]); T = np.concatenate([r['T'] + b for r, b in zip(self.rows, base)]); f = T.ravel(); n = len(P)
        C = P[T]; side = np.linalg.norm(np.roll(C, -1, 1) - np.roll(C, -2, 1), axis=2); round_ = np.maximum(1e-9, side.sum(1)); middle = (C * side[..., None]).sum(1) / round_[:, None]; face = np.cross(C[:, 1] - C[:, 0], C[:, 2] - C[:, 0]); big = np.maximum(1e-12, np.linalg.norm(face, axis=1)); r = big / round_; k = np.clip(.03 / np.maximum(r, 1e-9), 0, .6)
        Q = C + (middle[:, None] - C) * k[:, None, None] + (face / big[:, None])[:, None] * .0012; me = bpy.data.meshes.new('probe'); me.from_pydata(Q.reshape(-1, 3).tolist(), [], np.arange(len(f)).reshape(-1, 3).tolist()); me.polygons.foreach_set('use_smooth', [True] * len(T)); me.normals_split_custom_set(N[f].tolist()); me.materials.append(_chalk(.22)); probe = bpy.data.objects.new('probe', me); sc.collection.objects.link(probe)
        for ray in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(probe, 'visible_' + ray, False)
        for q in list(bpy.context.selected_objects): q.select_set(False)
        a = me.color_attributes.new('ao', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = a; probe.select_set(True); bpy.context.view_layer.objects.active = probe; sc.render.bake.target = 'VERTEX_COLORS'; sc.render.bake.margin = 0; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
        c = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4)[:, 0]; bpy.data.objects.remove(probe)
        up = np.concatenate([r['N'] for r in self.rows])[:, 2]; free = (1 + up) / 2 + (1 - up) / 2 * (SNOW if ground else 1)
        s = np.bincount(f, c, n); k = np.maximum(1, np.bincount(f, minlength=n)); v = np.clip(dark + (1 - dark) * (s / k / free) ** soft, 0, 1)
        if ground:  # what goes on under the snow is as bright down there as where it goes in, or its foot would look burned
            deep = P[:, 2] < low + .01; seen = np.where(deep, 0, v)[T].max(1); best = np.zeros(n); np.maximum.at(best, f, np.repeat(seen, 3)); v = np.where(deep, best, v)
            lost = deep & (v <= 0)  # and what only touches other corners down there takes most of the light that is found above it
            if lost.any() and (~deep).any(): v[lost] = v[~deep][cKDTree(P[~deep]).query(P[lost], min(24, int((~deep).sum())))[1]].reshape(int(lost.sum()), -1).max(1) * .8
        for r, b in zip(self.rows, base): r['ao'] = v[b:b + len(r['P'])] if r['sheet'] != 'snow' else .35 + .65 * v[b:b + len(r['P'])]  # light goes through snow, so its corners are never black
        bpy.data.objects.remove(o)
        if ground: bpy.data.objects.remove(g)
        for q in hide: q.hide_render = False
        return self

    @property
    def count(self): return sum(len(r['T']) for r in self.rows)


def bit(name, pad=2):
    """Where one of the small parts lies on its sheet (art/things_bits.py): left, top, right, bottom."""
    from things_bits import SPOTS, N
    x, y, w, h = SPOTS[name]; return (x + pad) / N, (y + pad) / N, (x + w - pad) / N, (y + h - pad) / N


def _chalk(v):
    """A dull gray, for the light."""
    name = f'chalk {v}'
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (v, v, v, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; return m


def _fill(p):
    n = len(p); area = ((p[:, 0] * np.roll(p[:, 1], -1)) - (np.roll(p[:, 0], -1) * p[:, 1])).sum() / 2; e = np.roll(p, -1, 0) - p; turn = e[:, 0] * np.roll(e[:, 1], -1) - e[:, 1] * np.roll(e[:, 0], -1)
    if (turn * np.sign(area) > -1e-12).all(): return np.array([(0, i, i + 1) for i in range(1, n - 1)])
    from mathutils.geometry import tessellate_polygon
    return np.array(tessellate_polygon([[Vector((x, y, 0)) for x, y in p]]))


def _weld(P, N, UV):
    """Corners that are the same in every way become one."""
    key = np.round(np.concatenate([P * 2e4, N * 400, UV * 4e3], 1)).astype(np.int64); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); return P[first], N[first], UV[first], back.reshape(-1, 3)


def _block(X, Y, low, high, full, step):
    """Columns of snow as one closed mesh, smooth on top."""
    J, I = np.nonzero(full); num = -np.ones(full.shape, np.int64); num[J, I] = np.arange(len(J)); h = step / 2
    # Heights at the corners of every square, as the mean of the squares around it.
    pad = lambda a: np.pad(a, 1); f = pad(full.astype(float)); hi, lo = pad(np.where(full, high, 0)), pad(np.where(full, low, 0)); s = lambda a: a[:-1, :-1] + a[1:, :-1] + a[:-1, 1:] + a[1:, 1:]; w = s(f); th, tl = s(hi) / np.maximum(w, 1), s(lo) / np.maximum(w, 1)
    cn = -np.ones(w.shape, np.int64); cj, ci = np.nonzero(w > 0); cn[cj, ci] = np.arange(len(cj)); k = len(cj); gx, gy = X[0] + ci * step - h, Y[0] + cj * step - h; V = np.concatenate([np.stack([gx, gy, th[cj, ci]], -1), np.stack([gx, gy, tl[cj, ci]], -1)]); F = []
    a, b, c, d = cn[J, I], cn[J, I + 1], cn[J + 1, I + 1], cn[J + 1, I]; F += np.stack([a, b, c, d], -1).tolist(); F += (np.stack([d, c, b, a], -1) + k).tolist(); g = np.pad(full, 1)
    for dj, di, p, q in ((-1, 0, a, b), (0, 1, b, c), (1, 0, c, d), (0, -1, d, a)): out = ~g[J + 1 + dj, I + 1 + di]; F += np.stack([q[out], p[out], p[out] + k, q[out] + k], -1).tolist()
    return V, F


# ------------------------------------------------------------------------------------------ out
def begin(n=7):
    bpy.ops.wm.read_factory_settings(use_empty=True); seed(n)


def write(name, models, folder):
    """One file for the game with all of these models in it. Each part is called after its model, its sheet and its flag."""
    from export import save_model
    made = []
    for m in models:
        o = m.mesh(m.name)
        for i, s in enumerate(o.material_slots):
            s.link = 'OBJECT'; n = f'{m.name}|{s.material.name if s.material else o.data.materials[i].name}'; s.material = bpy.data.materials.get(n) or bpy.data.materials.new(n)
        made.append(o); print(f'  {m.name}: {m.count} triangles')
    save_model(name, made, folder)
    for o in made: bpy.data.objects.remove(o)


_pictures = {}
def preview(items, out, cam=(3, -5, 2), to=(0, 0, 1), lens=45, size=(900, 600), samples=24, ground=(.80, .84, .92), sun=(254, 12), power=3.2, sky=.9, textures=f'{HERE}/../public/real', bare=False):
    """A quick look at models with the same sheets as in the game. `items` are models or (model, place)."""
    from PIL import Image
    sc = bpy.context.scene
    for o in list(sc.objects): bpy.data.objects.remove(o)
    if not _pictures:
        for kind in ('color', 'shape'):
            a = np.asarray(Image.open(f'{textures}/things_{kind}.webp').convert('RGBA'), np.float32) / 255
            for i, s in enumerate(SHEETS):
                t = a[i * 1024:(i + 1) * 1024][::-1]; im = bpy.data.images.new(f'{s}_{kind}', 1024, 1024, alpha=True, float_buffer=False); im.colorspace_settings.name = 'sRGB' if kind == 'color' else 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(t.ravel()); im.pack(); _pictures[s, kind] = im
    for it in items:
        m, M = it if isinstance(it, tuple) else (it, None); o = m.mesh(m.name + '.look')
        if M is not None: o.matrix_world = Matrix(M.tolist())
        for i, s in enumerate(o.material_slots):
            sheet = o.data.materials[i].name.split('|')[0]; s.link = 'OBJECT'; s.material = _paint(sheet)
    bpy.ops.mesh.primitive_plane_add(size=300); g = bpy.context.object; gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*ground, 1); gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9; g.data.materials.append(gm)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; n = w.node_tree; t = n.nodes.new('ShaderNodeTexSky'); t.sky_type = 'MULTIPLE_SCATTERING'; t.sun_disc = False; t.sun_elevation = math.radians(max(3, sun[1])); t.sun_rotation = math.radians(sun[0]); n.links.new(t.outputs[0], n.nodes['Background'].inputs[0]); n.nodes['Background'].inputs[1].default_value = sky * .22
    sd = bpy.data.lights.new('s', 'SUN'); sd.energy = power; sd.angle = math.radians(.6); sd.color = (1, .78, .55); so = bpy.data.objects.new('s', sd); sc.collection.objects.link(so); a, e = math.radians(sun[0]), math.radians(sun[1]); so.rotation_euler = Vector((-math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), -math.sin(e))).to_track_quat('-Z', 'Y').to_euler()
    cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); sc.collection.objects.link(co); sc.camera = co; co.location = cam; co.rotation_euler = (Vector(to) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler(); cd.angle = math.radians(lens); cd.clip_start = .01
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = samples; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.resolution_x, sc.render.resolution_y = size; sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = 0; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = out; bpy.ops.render.render(write_still=True)


def _paint(sheet):
    name = f'look {sheet}'
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; new = n.nodes.new; ln = n.links.new
    metal = dict(zinc=.72, tin=.55, slide=1, paint=.35).get(sheet, 0); covers = sheet in ('paint', 'slide')
    uv = new('ShaderNodeUVMap'); uv.uv_map = 'uv'; mo = new('ShaderNodeUVMap'); mo.uv_map = 'more'; sp = new('ShaderNodeSeparateXYZ'); ln(mo.outputs[0], sp.inputs[0])
    c = new('ShaderNodeTexImage'); c.image = _pictures[sheet, 'color']; ln(uv.outputs[0], c.inputs[0]); s = new('ShaderNodeTexImage'); s.image = _pictures[sheet, 'shape']; ln(uv.outputs[0], s.inputs[0]); t = new('ShaderNodeVertexColor'); t.layer_name = 'tint'
    g = new('ShaderNodeVectorMath'); g.operation = 'MULTIPLY'; ln(t.outputs[0], g.inputs[0]); ln(t.outputs[0], g.inputs[1]); mul = new('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY'; ln(c.outputs[0], mul.inputs[0]); ln(g.outputs[0], mul.inputs[1]); sh = new('ShaderNodeSeparateColor'); ln(s.outputs[0], sh.inputs[0])
    if covers:
        h = new('ShaderNodeMath'); h.operation = 'MULTIPLY_ADD'; h.inputs[1].default_value = 2; h.inputs[2].default_value = -1; ln(c.outputs[1], h.inputs[0]); r = new('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; ln(h.outputs[0], r.inputs[0]); lo = new('ShaderNodeMath'); lo.operation = 'SUBTRACT'; lo.inputs[1].default_value = .05; hi = new('ShaderNodeMath'); hi.operation = 'ADD'; hi.inputs[1].default_value = .05; ln(sp.outputs[0], lo.inputs[0]); ln(sp.outputs[0], hi.inputs[0]); ln(lo.outputs[0], r.inputs[1]); ln(hi.outputs[0], r.inputs[2])
        mx = new('ShaderNodeMix'); mx.data_type = 'RGBA'; ln(r.outputs[0], mx.inputs[0]); ln(c.outputs[0], mx.inputs[6]); ln(g.outputs[0], mx.inputs[7]); ln(mx.outputs[2], b.inputs['Base Color']); me = new('ShaderNodeMath'); me.operation = 'MULTIPLY_ADD'; me.inputs[1].default_value = -metal; me.inputs[2].default_value = metal; ln(r.outputs[0], me.inputs[0]); ln(me.outputs[0], b.inputs['Metallic'])
    else: ln(mul.outputs[0], b.inputs['Base Color']); b.inputs['Metallic'].default_value = metal
    ln(sh.outputs[2], b.inputs['Roughness'])
    # Green points down the picture in the game, and up in Blender.
    fl = new('ShaderNodeCombineColor'); inv = new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; ln(sh.outputs[1], inv.inputs[1]); ln(sh.outputs[0], fl.inputs[0]); ln(inv.outputs[0], fl.inputs[1]); fl.inputs[2].default_value = .95; nm = new('ShaderNodeNormalMap'); nm.uv_map = 'uv'; ln(fl.outputs[0], nm.inputs[1]); ln(nm.outputs[0], b.inputs['Normal'])
    em = new('ShaderNodeMath'); em.operation = 'MULTIPLY'; em.inputs[1].default_value = 6; ln(sp.outputs[1], em.inputs[0]); ln(mul.outputs[0], b.inputs['Emission Color']); ln(em.outputs[0], b.inputs['Emission Strength']); return m
