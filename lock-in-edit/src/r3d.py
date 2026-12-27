"""Python side of the renderer: meshes, cameras, lights, accumulation (AA + motion blur + depth of field)."""
import ctypes as C, numpy as np, os, trimesh
P = '/tmp/claude-0/s/186910648072/scratchpad/'
lib = C.CDLL(P + 'src/rast.so')
fp = C.POINTER(C.c_float); ip = C.POINTER(C.c_int)
def F(a): return a.ctypes.data_as(fp)
def I(a): return a.ctypes.data_as(ip)
TH = int(os.environ.get('R3D_THREADS', '4'))

class CLight(C.Structure):
    _fields_ = [('pos', C.c_float * 3), ('dir', C.c_float * 3), ('col', C.c_float * 3), ('radius2', C.c_float), ('cospow', C.c_float), ('bias', C.c_float), ('noff', C.c_float),
                ('M', C.c_float * 16), ('map', fp), ('size', C.c_int), ('inst', C.c_int), ('kind', C.c_int), ('pcf', C.c_int)]
class CMat(C.Structure):
    _fields_ = [('base', C.c_float * 3), ('vein', C.c_float), ('veinscale', C.c_float), ('bump', C.c_float), ('bumpscale', C.c_float), ('rough', C.c_float), ('spec', C.c_float), ('wrap', C.c_float),
                ('aoPow', C.c_float), ('ambient', C.c_float * 3), ('crackW', C.c_float), ('crackT', C.c_float), ('crackSoft', C.c_float), ('heat', C.c_float), ('crackCol', C.c_float * 3),
                ('goldMix', C.c_float), ('innerHeat', C.c_float), ('rimPow', C.c_float), ('rimAmt', C.c_float), ('rimCol', C.c_float * 3), ('dirt', C.c_float), ('emit', C.c_float * 3), ('tex', C.c_float)]
class CTex(C.Structure):
    _fields_ = [('data', fp), ('w', C.c_int), ('h', C.c_int), ('c', C.c_float * 3), ('R', C.c_float), ('right', C.c_float * 3), ('up', C.c_float * 3), ('gain', C.c_float)]
def mat(**k):
    d = dict(base=(.78, .75, .70), vein=.28, veinscale=2.6, bump=.35, bumpscale=95., rough=.42, spec=.045, wrap=.12, aoPow=1.3, ambient=(0, 0, 0), crackW=0., crackT=0., crackSoft=.08, heat=0.,
             crackCol=(1., .34, .07), goldMix=0., innerHeat=0., rimPow=3., rimAmt=0., rimCol=(1, 1, 1), dirt=.45, emit=(0, 0, 0), tex=0.); d.update(k); m = CMat()
    for a, v in d.items():
        if isinstance(v, (tuple, list, np.ndarray)): getattr(m, a)[:] = [float(x) for x in v]
        else: setattr(m, a, float(v))
    return m

def norm(v): v = np.asarray(v, np.float64); return v / np.linalg.norm(v)
def lookat(eye, at, up=(0, 0, 1), roll=0.):
    f = norm(np.subtract(at, eye)); r = norm(np.cross(f, up)); u = np.cross(r, f)
    if roll: c, s = np.cos(roll), np.sin(roll); r, u = r * c + u * s, u * c - r * s
    M = np.eye(4); M[0, :3], M[1, :3], M[2, :3] = r, u, -f; M[:3, 3] = -M[:3, :3] @ np.asarray(eye, np.float64); return M
def persp(fovy, aspect, near=.01, far=100., shift=(0, 0)):
    t = 1 / np.tan(np.radians(fovy) / 2); M = np.zeros((4, 4)); M[0, 0] = t / aspect; M[1, 1] = t; M[2, 2] = -(far + near) / (far - near); M[2, 3] = -2 * far * near / (far - near); M[3, 2] = -1
    M[0, 2] = -shift[0]; M[1, 2] = -shift[1]; return M
def ortho(r, zr): M = np.eye(4); M[0, 0] = M[1, 1] = 1 / r; M[2, 2] = -1 / zr; return M
def rot(axis, a):
    x, y, z = norm(axis); c, s = np.cos(a), np.sin(a); k = 1 - c
    return np.array([[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]])
def eul(rx, ry, rz): return rot((0, 0, 1), np.radians(rz)) @ rot((0, 1, 0), np.radians(ry)) @ rot((1, 0, 0), np.radians(rx))

# rotations that stand each scan up with its face toward -Y
UP = {'HosmerHD': (0, 0, 180), 'hermesHD': (90, 0, 0), 'Plato': (90, 0, 180), 'Hosmer': (0, 0, 180), 'Mars': (-90, 0, 0), 'hermes': (90, 0, 0), 'DH1_Epic-and-Metro': (0, 0, 90), 'DH2_Socrates-and-Seneca': (0, 0, 0),
      'DH3_Thucydides-and-Herodotus': (0, 0, 90), 'Le_Transi_De_Rene_De_Chalon': (90, 0, 0), 'Horse_Head': (-90, 0, 0), 'Glykon': (90, 0, 90), 'Mercury': (90, 0, 180),
      'Ephebe': (180, 0, 0), 'Portrait_Statue_Of_-Aule_Meteli': (180, 0, 0), 'Bearded-Man': (180, 0, 0)}

class Mesh:
    def __init__(s, V, F_, N=None, O=None, ao=None, matid=0, inst=0):
        s.V = np.ascontiguousarray(V, np.float32); s.F = np.ascontiguousarray(F_, np.int32); s.n = len(s.V)
        if N is None: N = np.zeros_like(s.V); lib.vnormals(F(s.V), s.n, I(s.F), len(s.F), F(N))
        s.N = np.ascontiguousarray(N, np.float32); s.O = np.ascontiguousarray(s.V if O is None else O, np.float32).copy()
        s.A = np.zeros((s.n, 7), np.float32); s.A[:, 0] = 1 if ao is None else ao; s.A[:, 1] = 9; s.A[:, 2] = 9; s.A[:, 6] = 9; s.A[:, 4] = matid
        s.Inst = np.full(len(s.F), inst, np.int32)
    def moved(s, R=np.eye(3), t=(0, 0, 0), k=1., matid=None, inst=0):
        m = Mesh.__new__(Mesh); m.V = ((s.V * k) @ np.asarray(R, np.float32).T + np.asarray(t, np.float32)).astype(np.float32); m.N = (s.N @ np.asarray(R, np.float32).T).astype(np.float32)
        m.F = s.F; m.O = s.O; m.A = s.A.copy(); m.n = s.n
        if matid is not None: m.A[:, 4] = matid
        m.Inst = np.full(len(s.F), inst, np.int32); return m
def join(ms):
    m = Mesh.__new__(Mesh); off = np.cumsum([0] + [x.n for x in ms[:-1]])
    m.V = np.concatenate([x.V for x in ms]); m.N = np.concatenate([x.N for x in ms]); m.O = np.concatenate([x.O for x in ms]); m.A = np.concatenate([x.A for x in ms])
    m.F = np.concatenate([x.F + o for x, o in zip(ms, off)]).astype(np.int32); m.Inst = np.concatenate([x.Inst for x in ms]); m.n = len(m.V)
    for a in ('V', 'N', 'O', 'A', 'F', 'Inst'): setattr(m, a, np.ascontiguousarray(getattr(m, a)))
    return m

def raster(V, F_, M, W, H, orth=False, ids=True, near=.02):
    K = np.full((H, W), -1e30, np.float32); M = np.ascontiguousarray(M, np.float32)
    T = np.full((H, W), -1, np.int32) if ids else None; B = np.zeros((H, W, 2), np.float32) if ids else None
    lib.raster(F(V), len(V), I(F_), len(F_), F(M), int(orth), W, H, F(K), I(T) if ids else None, F(B) if ids else None, TH, C.c_float(near)); return K, T, B

def bake_ao(m, n=110, size=900, cache=None):
    if cache and os.path.exists(cache): m.A[:, 0] = np.load(cache); return
    num = np.zeros(m.n, np.float32); den = np.zeros(m.n, np.float32); c = (m.V.min(0) + m.V.max(0)) / 2; r = np.linalg.norm(m.V - c, axis=1).max()
    for i in range(n):
        z = 1 - 2 * (i + .5) / n; ph = i * 2.399963; d = np.array([np.sqrt(1 - z * z) * np.cos(ph), np.sqrt(1 - z * z) * np.sin(ph), z])
        M = (ortho(r * 1.02, r * 2) @ lookat(c + d * r, c, up=(0, 0, 1) if abs(z) < .95 else (1, 0, 0))).astype(np.float32); K, _, _ = raster(m.V, m.F, M, size, size, True, False)
        lib.ao_accum(F(m.V), F(m.N), m.n, F(np.ascontiguousarray(M)), F(K), size, F(d.astype(np.float32)), C.c_float(.006), C.c_float(r * .004), F(num), F(den), TH)
    ao = np.where(den > 0, num / np.maximum(den, 1e-6), .2).astype(np.float32); m.A[:, 0] = ao
    if cache: np.save(cache, ao)

def scan(name, faces=None):
    """scan, stood upright, unit height, AO baked and cached"""
    c = P + 'assets/scans/prep/' + name + (f'_{faces}' if faces else ''); t = trimesh.load(P + 'assets/scans/prep/' + name + '.ply', process=False)
    V, Fc = np.asarray(t.vertices, np.float32), np.asarray(t.faces, np.int32)
    if faces and len(Fc) > faces:
        if os.path.exists(c + '.npz'): z = np.load(c + '.npz'); V, Fc = z['V'], z['F']
        else:
            import fast_simplification as fs; V, Fc = fs.simplify(V, Fc, target_reduction=1 - faces / len(Fc)); np.savez(c + '.npz', V=V, F=Fc)
    m = Mesh(V @ eul(*UP[name]).astype(np.float32).T, Fc); bake_ao(m, cache=c + '_ao.npy'); veins(m); return m

def veins(m, sc=2.6):
    def n(P_, k, o): out = np.zeros(m.n, np.float32); Q = np.ascontiguousarray(P_, np.float32); lib.fbm_points(F(Q), m.n, C.c_float(k), o, F(out), TH); return out
    wx = n(m.O + np.float32([5 / sc, 0, 0]), sc, 4); wy = n(m.O + np.float32([0, 9 / sc, 0]), sc, 4)
    v = n(m.O + np.stack([3 * wx, 3 * wy, 2 * wx], 1).astype(np.float32) / sc, sc, 5); v = np.clip(np.abs(v - .49) * 9, 0, 1); m.A[:, 5] = 1 - (1 - v) ** 2

class Light:
    def __init__(s, pos, at, col, fov=95, radius=.03, cospow=0., size=1024, bias=.010, noff=.004, inst=-1, pcf=1, shadow=True, direc=False, span=1.2):
        s.pos, s.at, s.col, s.fov, s.radius, s.cospow, s.size, s.bias, s.noff, s.inst, s.pcf, s.shadow, s.direc, s.span = pos, at, np.asarray(col, np.float64), fov, radius, cospow, size, bias, noff, inst, pcf, shadow, direc, span
        s.map = None; s.M = np.eye(4)
    def bake(s, m, near=.03):
        up = (0, 0, 1) if abs(norm(np.subtract(s.at, s.pos))[2]) < .97 else (0, 1, 0)
        if s.direc: s.M = ortho(s.span, s.span * 4) @ lookat(s.pos, s.at, up)
        else: s.M = persp(s.fov, 1., .02, 50) @ lookat(s.pos, s.at, up)
        if s.shadow: s.map, _, _ = raster(m.V, m.F, s.M, s.size, s.size, s.direc, False, near)
        return s
    def c(s, gain=1.):
        l = CLight(); l.pos[:] = [float(x) for x in s.pos]; l.dir[:] = [float(x) for x in norm(np.subtract(s.at, s.pos))]; l.col[:] = [float(x) for x in s.col * gain]
        l.radius2 = s.radius ** 2; l.cospow = s.cospow; l.bias = s.bias; l.noff = s.noff; l.M[:] = [float(x) for x in np.asarray(s.M).ravel()]; l.map = F(s.map) if s.map is not None else None
        l.size = s.size; l.inst = s.inst; l.kind = int(s.direc); l.pcf = s.pcf; return l

def panel(pos, at, w, h, nx, ny, col, up=(0, 0, 1), **k):
    """area light as a grid of shadowed points (each gets its own colour later: that is what lets a feed light a face)"""
    f = norm(np.subtract(at, pos)); r = norm(np.cross(f, up)); u = np.cross(r, f); L = []
    for j in range(ny):
        for i in range(nx):
            q = np.asarray(pos, np.float64) + r * w * ((i + .5) / nx - .5) + u * h * (.5 - (j + .5) / ny)
            L.append(Light(q, q + f, np.asarray(col, np.float64) / (nx * ny), cospow=1.2, **k))
    return L

class Cam:
    def __init__(s, eye, at, fov=24, roll=0., aperture=0., focus=None, shift=(0, 0), up=(0, 0, 1)):
        s.eye, s.at, s.fov, s.roll, s.ap, s.focus, s.shift, s.up = np.asarray(eye, np.float64), np.asarray(at, np.float64), fov, roll, aperture, focus, shift, up
    def matrix(s, W, H, jit=(0, 0), lens=(0, 0)):
        f = norm(s.at - s.eye); r = norm(np.cross(f, s.up)); u = np.cross(r, f); d = s.focus if s.focus else np.linalg.norm(s.at - s.eye)
        e = s.eye + r * lens[0] * s.ap + u * lens[1] * s.ap; t = 1 / np.tan(np.radians(s.fov) / 2)
        # off-axis projection keeps the focal plane pinned while the eye moves over the aperture
        sx = lens[0] * s.ap / d * t / (W / H); sy = lens[1] * s.ap / d * t
        V = lookat(e, e + f, s.up, s.roll) if not s.roll else lookat(e, e + f, s.up, s.roll)
        M = persp(s.fov, W / H, .02, 60, (0, 0)); M[0, 2] += -(s.shift[0] + sx + jit[0] * 2 / W); M[1, 2] += -(s.shift[1] + sy + jit[1] * 2 / H); return M @ V, e

def sub_samples(n, seed=0):
    out = []
    for i in range(n):
        a = (i + .5) / n; r = np.sqrt(a); th = i * 2.399963 + seed; out.append(((((i * .7548776662) % 1) - .5, ((i * .5698402910) % 1) - .5), (r * np.cos(th), r * np.sin(th)), (i + .5) / n))
    return out

def render(m, camfn, lightfn, mats, W=1080, H=1920, n=8, shutter=.5, geo=None, want_depth=False, inst=None, tex=None, seed=0, maskmat=None):
    """inst: list of per-instance light lists (lightfn then returns only global lights). tex: (img float RGB, centre, radius, gain)
    camfn(u)->Cam, lightfn(u)->[CLight], geo(u)->(V,N) for deforming meshes; u in [0,1) across the shutter"""
    acc = np.zeros((H, W, 3), np.float32); cov = np.zeros((H, W), np.float32); dep = None; msk = np.zeros((H, W), np.float32)
    Ms = (CMat * len(mats))(*mats)
    Ls = None
    if inst is not None:
        Ls = np.zeros((len(inst), 2), np.int32)
    for jit, lens, u in sub_samples(n, seed):
        cam = camfn(u * shutter); VP, eye = cam.matrix(W, H, jit, lens); V, N = (m.V, m.N) if geo is None else geo(u * shutter)
        K, T, B = raster(V, m.F, VP, W, H); L = list(lightfn(u * shutter)); nG = len(L)
        if inst is not None:
            for i, q in enumerate(inst): Ls[i] = (len(L), len(q)); L += q
        La = (CLight * max(1, len(L)))(*L); TX = None
        if tex is not None:
            f_ = norm(cam.at - cam.eye); r_ = norm(np.cross(f_, cam.up)); u_ = np.cross(r_, f_); TX = CTex(); TX.data = F(tex[0]); TX.h, TX.w = tex[0].shape[:2]; TX.c[:] = [float(q) for q in tex[1]]; TX.R = tex[2]; TX.right[:] = [float(q) for q in r_]; TX.up[:] = [float(q) for q in u_]; TX.gain = tex[3]
        out = np.zeros((H, W, 3), np.float32)
        lib.shade(W, H, F(K), I(T), F(B), F(V), F(N), F(m.O), F(m.A), 7, I(m.F), I(m.Inst), F(eye.astype(np.float32)), La, len(L), Ms, F(out), TH, I(Ls) if Ls is not None else None, nG, C.byref(TX) if TX is not None else None)
        acc += out; cov += (T >= 0)
        if maskmat is not None: msk += np.isin(m.A[m.F[np.maximum(T, 0), 0], 4], maskmat) & (T >= 0)
        if want_depth and dep is None: dep = np.where(T >= 0, 1 / np.maximum(K, 1e-6), 1e3)
    acc /= n; cov /= n; r = (acc, cov) + ((dep,) if want_depth else ()) + ((msk / n,) if maskmat is not None else ()); return r

def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def ease_out(x, p=3): return 1 - (1 - np.clip(x, 0, 1)) ** p
def ease_in(x, p=3): return np.clip(x, 0, 1) ** p
def mixv(a, b, t): return np.asarray(a, np.float64) * (1 - t) + np.asarray(b, np.float64) * t
def tomap(x, expo=1., g=2.2): x = np.maximum(x * expo, 0); x = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); return np.clip(x, 0, 1) ** (1 / g)

def slab(w, h, d, r=.16, seg=10, matid=0):
    """rounded phone body, centred, screen toward -Y... front face is a separate emissive sheet"""
    r = r * w; pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1): a = np.radians(a0 + 90 * i / seg); pts.append((cx + r * np.cos(a), cz + r * np.sin(a)))
    p = np.array(pts); m = len(p); V = []; F_ = []
    rings = [(-d / 2, .94), (-d / 2 + d * .18, 1.), (d / 2 - d * .18, 1.), (d / 2, .94)]
    for y, s in rings: V += [(x - np.sign(x) * (1 - s) * w * .5, y, z - np.sign(z) * (1 - s) * w * .5) for x, z in p]
    for k in range(3):
        for i in range(m): a, b = k * m + i, k * m + (i + 1) % m; F_ += [(a, b, b + m), (a, b + m, a + m)]
    for k, base in ((0, 0), (1, 3 * m)):
        c = len(V); V.append((0, rings[0][0] if k == 0 else rings[3][0], 0)); F_ += [(c, base + i, base + (i + 1) % m) for i in range(m)]
    V = np.array(V, np.float32); F_ = np.array(F_, np.int32); T_ = V[F_]; V = T_.reshape(-1, 3); nn = np.cross(T_[:, 1] - T_[:, 0], T_[:, 2] - T_[:, 0]); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12
    cen = T_.mean(1); s = np.sign((nn * cen).sum(1)); nn *= np.where(s == 0, 1, s)[:, None]; return Mesh(V, np.arange(len(V)).reshape(-1, 3), np.repeat(nn, 3, 0), matid=matid)
def sheet(w, h, r=.13, seg=10, y=0., matid=0):
    r = r * w; pts = [(0, 0)]
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1): a = np.radians(a0 + 90 * i / seg); pts.append((cx + r * np.cos(a), cz + r * np.sin(a)))
    V = np.array([(x, y, z) for x, z in pts], np.float32); m = len(V) - 1; F_ = np.array([(0, 1 + i, 1 + (i + 1) % m) for i in range(m)], np.int32); return Mesh(V, F_, np.tile(np.float32([[0, 1, 0]]), (m + 1, 1)), matid=matid)
def basis(fwd, up=(0, 0, 1)):
    """rotation taking local +Y to fwd, local Z near up"""
    f = norm(fwd); r = norm(np.cross(f, up)); u = np.cross(r, f); return np.stack([r, f, u], 1)

def project(cam, pts, W, H): M, _ = cam.matrix(W, H); q = np.c_[np.asarray(pts, float), np.ones(len(pts))] @ M.T; q = q[:, :2] / q[:, 3:]; return np.stack([(q[:, 0] * .5 + .5) * W, (.5 - q[:, 1] * .5) * H], 1)

# ---- shattering: a hollow marble shell cut along noisy Voronoi walls; insides glow
def shatter(m, nseed=120, thick=.034, center=(0, 0, .17), origin=(-.03, -.27, .26), seed=5, crackjag=.030, zmin=-.5):
    r = np.random.default_rng(seed); V, N, Fc = m.V, m.N, m.F; pick = r.choice(m.n, 6000, replace=False); w = np.exp(-((V[pick] - np.array(origin)) ** 2).sum(1) / .10) + .16; pick = pick[r.permutation(len(pick))]
    seeds = []; pr = r.random(6000) 
    for k, i in enumerate(pick):                                          # poisson-ish: small pieces around the face, bigger ones elsewhere
        d0 = (.040 + .135 * (1 - np.exp(-((V[i] - np.array(origin)) ** 2).sum() / .075))) * (.62 + .85 * r.random()); 
        if all(((V[i] - s) ** 2).sum() > d0 * d0 for s in seeds): seeds.append(V[i])
        if len(seeds) >= nseed: break
    S = np.array(seeds, np.float32); ns = lambda k, sc, o: (lambda out_: (lib.fbm_points(F(np.ascontiguousarray(V + np.float32(o))), m.n, C.c_float(sc), k, F(out_), TH), out_)[1])(np.zeros(m.n, np.float32))
    Q = V + crackjag * 2.6 * np.stack([ns(5, 7, (3, 1, 7)) - .47, ns(5, 7, (11, 5, 2)) - .47, ns(5, 7, (6, 13, 4)) - .47], 1) + crackjag * .55 * np.stack([ns(3, 46, (3, 1, 7)) - .43, ns(3, 46, (11, 5, 2)) - .43, ns(3, 46, (6, 13, 4)) - .43], 1)
    from scipy.spatial import cKDTree; d, ix = cKDTree(S).query(Q, 2); edge_ = ((d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(S[ix[:, 0]] - S[ix[:, 1]], axis=1) + 1e-9)).astype(np.float32); tm_ = np.linalg.norm(V - np.array(origin), axis=1); tm_ = (tm_ / .85 + .25 * (ns(3, 5, (1, 2, 3)) - .45)).astype(np.float32)
    S2 = V[r.choice(m.n, 520, replace=False)]; d_, i_ = cKDTree(S2).query(Q + .012 * np.stack([ns(3, 60, (7, 7, 1)) - .43] * 3, 1), 2); hair = ((d_[:, 1] ** 2 - d_[:, 0] ** 2) / (2 * np.linalg.norm(S2[i_[:, 0]] - S2[i_[:, 1]], axis=1) + 1e-9)).astype(np.float32) / np.clip(.25 + 2.2 * (ns(2, 6, (9, 2, 5)) - .30), .02, 1)
    fid = cKDTree(S).query(Q[Fc].mean(1), 1)[1]; order = np.argsort(fid, kind='stable'); parts = []; Sid = []; piv = []
    for s in range(len(S)):
        fs_ = Fc[fid == s]
        if len(fs_) < 40: piv.append(S[s]); continue
        u, inv = np.unique(fs_, return_inverse=True); f = inv.reshape(-1, 3).astype(np.int32); vo, no = V[u], N[u]; k = len(u); ctr = vo.mean(0); th = thick * (.8 + .5 * r.random())
        # keep it a shell: push the inside toward the core a little, never past it
        vi = vo - no * th * .8 - (vo - np.array(center, np.float32)) * .05; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); key = np.sort(e, 1); uq, idx, cnt = np.unique(key[:, 0].astype(np.int64) * k + key[:, 1], return_index=True, return_counts=True); be = e[idx[cnt == 1]]
        a, b = be[:, 0], be[:, 1]; nb = len(be); W_ = np.concatenate([vo[a], vo[b], vi[b], vi[a]]); wn = np.cross(vo[b] - vo[a], vi[a] - vo[a]); wn /= np.linalg.norm(wn, axis=1, keepdims=True) + 1e-12; i0 = np.arange(nb)
        VV = np.concatenate([vo, vi, W_]); NN = np.concatenate([no, -no, np.tile(wn, (4, 1))]); FF = np.concatenate([f, f[:, ::-1] + k, np.stack([2 * k + i0, 2 * k + nb + i0, 2 * k + 2 * nb + i0], 1), np.stack([2 * k + i0, 2 * k + 2 * nb + i0, 2 * k + 3 * nb + i0], 1)])
        p = Mesh(VV, FF, NN); p.A[:k] = m.A[u]; p.A[:k, 1] = edge_[u]; p.A[:k, 2] = tm_[u]; p.A[:k, 6] = hair[u]; p.A[k:, 0] = .8; p.A[k:, 3] = 1; p.A[:, 4] = 0; parts.append(p); Sid.append(np.full(p.n, s, np.int32)); piv.append(ctr)
    j = join(parts); return j, np.concatenate(Sid), np.array(piv, np.float32), r
def pose(j, Sid, piv, R, T): Vo = np.empty_like(j.V); No = np.empty_like(j.N); lib.xform_shards(F(j.V), F(j.N), I(Sid), j.n, F(np.ascontiguousarray(R, np.float32)), F(np.ascontiguousarray(T, np.float32)), F(piv), F(Vo), F(No), TH); return Vo, No
def rots(ax, an):
    ax = ax / np.linalg.norm(ax, axis=1, keepdims=True); x, y, z = ax.T; c, s = np.cos(an), np.sin(an); k = 1 - c; return np.stack([c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k], 1).astype(np.float32)
