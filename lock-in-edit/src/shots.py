"""All 3D shots. usage: shots.py <shot> <frames a:b[:step]> [scale] [n]   -> render/<shot>/%04d.npy.. (float16 linear RGB + coverage)"""
import sys, time; sys.path.insert(0, '/tmp/claude-0/s/186910648072/scratchpad/src')
from r3d import *; import cv2
COLD = np.array([.42, .66, 1.0]); WARM = np.array([1.0, .84, .68]); FIRE = np.array([1., .33, .07])
SC = 1.0; NS = 8
def res(): return int(1080 * SC), int(1920 * SC)
def out(shot, f, a, c=None, extra=None):
    d = P + f"render/{os.environ.get('R3D_OUT', 'test')}/{shot}/"; os.makedirs(d, exist_ok=True); np.savez(d + f'{f:04d}.npz', rgb=a.astype(np.float16), cov=(np.clip(c, 0, 1) * 255).astype(np.uint8) if c is not None else np.zeros(1), **(extra or {}))

# ---- the feed as light: posts of cold colour that jump upward with every swipe
SWT = [.55, 1.2, 1.95, 2.6, 3.4, 4.1]
def feed_scroll(t): return sum(ease_out((t - s) / .22, 3) for s in SWT) + .02 * t
def feed_col(ny, nx, t, seed=0):
    s = feed_scroll(t); o = np.zeros((ny, nx, 3))
    for j in range(ny):
        for k in range(4):
            q = s + (j + (k + .5) / 4) / ny * 1.; p = int(np.floor(q)); r = np.random.default_rng(p * 7 + seed); h = r.random(); base = np.array([.45, .72, 1.05]) * (.45 + 1.0 * r.random()) * (np.array([1.25, .8, .95]) if h > .72 else (np.array([.7, 1.05, 1.1]) if h > .4 else 1)); edge_ = .35 if (q - p) < .06 else 1.
            o[j] += base * edge_ * (.8 + .4 * r.random(nx)[:, None]) / 4
    return o
def flick(t, seed=0): r = np.random.default_rng(seed); f = r.random(4) * 7 + 2; return 1 + .05 * np.sin(2 * np.pi * f[0] * t) + .035 * np.sin(2 * np.pi * f[1] * t + 1) + .02 * np.sin(2 * np.pi * f[2] * t + 2)

def plato_set(full=False):
    pl = scan('Plato', None if not full else None); pos = np.array([.0, -.64, -.13]); at = np.array([0, -.10, .17]); R = basis(at - pos)
    ph = [slab(.158, .325, .017, matid=1).moved(R, pos - R[:, 1] * .010), sheet(.150, .316, matid=2).moved(R, pos)]
    for x, z in ((.045, .118), (.045, .076)): ph.append(slab(.034, .034, .010, r=.5, matid=3).moved(R, pos + R @ np.array([x, -.021, z])))
    m = join([pl] + ph); sh = pl
    PN = panel(pos + R[:, 1] * .004, at, .150, .316, 3, 5, (1, 1, 1), size=1400, fov=112, pcf=0); RM = panel((-1.0, .95, .78), (0, 0, .2), .35, .35, 2, 2, (1, 1, 1), size=1200, fov=55, pcf=0) ; R2 = panel((1.1, .8, .35), (0, 0, .15), .3, .3, 2, 1, (1, 1, 1), size=1200, fov=55, pcf=0)
    for l in PN + RM + R2: l.bake(sh)
    return m, PN, RM, R2
def pmats(t, scr=1.): c = feed_col(1, 1, t)[0, 0]; return [mat(dirt=.6, vein=.34, rough=.36, spec=.055), mat(base=(.012, .012, .014), vein=0, bump=0, rough=.30, spec=.05, dirt=0, rimPow=3.5, rimAmt=.16 * scr, rimCol=COLD), mat(emit=tuple(c * 2.2 * scr)), mat(base=(.004, .004, .005), vein=0, bump=0, rough=.12, spec=.06, dirt=0)]
def plights(PN, RM, R2, t, scr=1., rim=1.):
    c = feed_col(5, 3, t).reshape(-1, 3) * flick(t) * .128 * scr; return [l.c(k) for l, k in zip(PN, c)] + [l.c(np.array([.16, .32, .95]) * .60 * rim) for l in RM] + [l.c(np.array([.14, .30, .9]) * .30 * rim) for l in R2]

def A1(fr):                                                                  # Plato, phone in the foreground, slow push
    m, PN, RM, R2 = plato_set(); W, H = res()
    for f in fr:
        t = f / 30; cam = lambda u: (lambda k: Cam(mixv((.64, -2.35, -.20), (.50, -2.02, -.14), k), mixv((0, -.12, .075), (0, -.12, .115), k), fov=29.5, aperture=.030, focus=float(np.linalg.norm(mixv((.64, -2.35, -.20), (.50, -2.02, -.14), k) - np.array([0, -.27, .2])))))(smooth((f + u) / 58))
        a, c = render(m, cam, lambda u: plights(PN, RM, R2, t), pmats(t), W, H, NS, seed=f); out('A1', f, a, c); print('A1', f, flush=True)
def A2(fr):                                                                  # over his shoulder: we see what he sees
    m, PN, RM, R2 = plato_set(); W, H = res(); pos = np.array([.0, -.64, -.13]); R = basis(np.array([0, -.10, .17]) - pos); cr = [pos + R @ np.array([x, 0, z]) for x, z in ((.075, .158), (-.075, .158), (-.075, -.158), (.075, -.158))]
    for f in fr:
        t = (f + 48) / 30
        def cam(u): k = (f + u) / 48; return Cam(mixv((-1.58, .66, .27), (-1.44, .68, .24), k), mixv((-.0, -.405, .035), (.0, -.435, .010), k), fov=32, aperture=.016, focus=1.86)
        a, c, mk = render(m, cam, lambda u: plights(PN, RM, R2, t), pmats(t), W, H, NS, seed=f, maskmat=[2]); out('A2', f, a, c, dict(mask=(mk * 255).astype(np.uint8), quad=project(cam(.25), cr, W, H))); print('A2', f, flush=True)

HEADS = [('DH2_Socrates-and-Seneca', 180), ('DH1_Epic-and-Metro', 0), ('Plato', 0), ('DH2_Socrates-and-Seneca', 0), ('DH1_Epic-and-Metro', 180)]
def head_types(faces):
    o = []
    for nm, yaw in HEADS: h = scan(nm, faces); o.append(h.moved(eul(0, 0, yaw), k=1.0 if nm == 'Plato' else (1.02 if 'DH2' in nm else 1.06)))
    return o
def crowd_set(rows, cols, faces, dx=.98, dy=1.18, seed=4):
    ty = head_types(faces); r = np.random.default_rng(seed); ms = []; lits = []; ph = []; fr_ = np.array([0, -1., 0]); base = []
    for h in ty:                                                           # one shadow set per head type
        fc = h.V[(h.V[:, 2] > .02)][:, 1].min(); pos = np.array([0, fc - .40, -.10]); at = np.array([0, fc + .12, .20]); L = panel(pos, at, .15, .31, 2, 3, (1, 1, 1), size=640, fov=112, pcf=1); [l.bake(h) for l in L]; base.append((pos, at, L))
    k = 0
    for j in range(rows):
        for i in range(cols):
            q = int(r.integers(0, 5)) if (j, i) != (0, cols // 2) else 0; t = np.array([(i - (cols - 1) / 2) * dx + (.5 * dx if j % 2 else 0) + r.normal() * .03, j * dy + r.normal() * .04, r.normal() * .015]); yaw = r.normal() * 3.5 if (j, i) != (0, cols // 2) else 0; Ry = eul(0, 0, yaw); h = ty[q].moved(Ry, t, matid=0, inst=k); ms.append(h); pos, at, L = base[q]; Rb = Ry @ basis(at - pos); pw = Ry @ pos + t
            ph += [slab(.158, .325, .016, seg=4, matid=1).moved(Rb, pw - Rb[:, 1] * .010, inst=-1), sheet(.150, .316, seg=4, matid=2 + k).moved(Rb, pw, inst=-1)]
            I4 = np.eye(4); I4[:3, :3] = Ry; I4[:3, 3] = t; inv = np.linalg.inv(I4); q_ = []
            for l in L: n_ = Light(Ry @ l.pos + t, Ry @ l.at + t, l.col, cospow=1.2, size=l.size, pcf=1, bias=.012); n_.map = l.map; n_.M = l.M @ inv; q_.append(n_)
            lits.append(q_); k += 1
    m = join(ms + ph); return m, lits, k
def B(fr):                                                                   # the whole of philosophy, scrolling
    rows, cols = 13, 9; m, lits, K_ = crowd_set(rows, cols, 36000); W, H = res(); RM = Light((-2, 30, 14), (0, 4, 0), (1, 1, 1), direc=True, shadow=False)
    for f in fr:
        t = f / 30; e = ease_out(f / 92, 2.4)
        def cam(u): k = ease_out((f + u) / 96, 2.2); return Cam(mixv((.34, -1.75, .30), (.0, -4.6, 3.05), k), mixv((.0, .1, .16), (.0, 3.3, -.10), k), fov=float(mixv([30], [37], k)[0]), aperture=.020 + .02 * k, focus=float(mixv([1.75], [6.2], k)[0]))
        cols_ = [feed_col(3, 2, t * (.8 + .4 * ((q * .618) % 1)) + q * 1.7, seed=q) for q in range(K_)]
        inst = [[l.c(c * .30 * flick(t, q)) for l, c in zip(L, cl.reshape(-1, 3))] for q, (L, cl) in enumerate(zip(lits, cols_))]
        mats = [mat(dirt=.55, vein=.3, rough=.40)] + [mat(base=(.01, .01, .012), vein=0, bump=0, rough=.3, dirt=0, rimPow=3, rimAmt=.10, rimCol=COLD)] + [mat(emit=tuple(c.mean((0, 1)) * 2.4)) for c in cols_]
        a, c = render(m, cam, lambda u: [RM.c(np.array([.10, .20, .55]) * .10)], mats, W, H, NS, seed=f, inst=inst); out('B', f, a, c); print('B', f, flush=True)

def D(fr):                                                                   # shadows on a wall
    ty = head_types(36000); W, H = res(); r = np.random.default_rng(2); ms = []
    for j, (y, xs) in enumerate(((0., (-1.05, -.36, .36, 1.05)), (-1.15, (-.62, .10, .80)))):
        for i, x in enumerate(xs): ms.append(ty[(i * 2 + j * 3 + 1) % 5].moved(eul(0, 0, 180 + r.normal() * 5), (x + r.normal() * .03, y + r.normal() * .05, -.62 + r.normal() * .03 - .10 * j)))
    hd = join(ms); hm = cv2.imread(P + 'assets/ph/tex/' + [f for f in os.listdir(P + 'assets/ph/tex') if 'cliff_side_disp' in f][0], -1); hm = hm.astype(np.float32); hm = hm if hm.ndim == 2 else hm[..., 0]; hm = (hm - hm.min()) / np.ptp(hm); al = cv2.imread(P + 'assets/ph/tex/cliff_side_diffuse.jpg').astype(np.float32)[..., ::-1] / 255
    nx, nz = 760, 1000; X, Z = np.meshgrid(np.linspace(-2.6, 2.6, nx), np.linspace(-2.6, 4.2, nz)); uu = ((X / 3.4) % 1 * (hm.shape[1] - 1)).astype(np.float32); vv = ((-Z / 3.4) % 1 * (hm.shape[0] - 1)).astype(np.float32); h = cv2.remap(cv2.GaussianBlur(hm, (0, 0), 1.6), uu, vv, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP); big = np.zeros(nx * nz, np.float32); q = np.ascontiguousarray(np.stack([X.ravel(), Z.ravel(), np.zeros(nx * nz)], 1), np.float32); lib.fbm_points(F(q), nx * nz, C.c_float(.9), 4, F(big), TH)
    Y = 2.3 - .34 * h - .55 * (big.reshape(nz, nx) - .5); V = np.stack([X, Y, Z], -1).reshape(-1, 3); ix = np.arange(nx * nz).reshape(nz, nx); a_, b_, c_, d_ = ix[:-1, :-1].ravel(), ix[:-1, 1:].ravel(), ix[1:, 1:].ravel(), ix[1:, :-1].ravel(); wl = Mesh(V, np.concatenate([np.stack([a_, b_, c_], 1), np.stack([a_, c_, d_], 1)])); wl.N *= np.sign(-wl.N[:, 1:2]); albedo = cv2.remap(al, uu, vv, cv2.INTER_LINEAR).reshape(-1, 3)
    from feed import clip as rd; hands = rd(P + 'assets/mk/40938.mp4', .4, 100, 540, 960, speed=.9, zoom=1.0)[..., 1].astype(np.float32); lo, hi = np.percentile(hands, 4), np.percentile(hands, 80); hands = np.clip((hands - lo) / (hi - lo), 0, 1)
    PJ = Light((-1.15, -3.2, -.9), (0, 2.2, .75), (1, 1, 1), size=1600, fov=60, pcf=1, bias=.006).bake(wl); rw, rh, cz = 1.62, 2.88, .80                                    # the lit window on the rock: exactly a phone's shape
    for f in fr:
        t = f / 30; k = smooth(f / 110); fl = flick(t * 2.2, 8) * (1 + .05 * np.sin(t * 23)); cam = lambda u: Cam(mixv((.0, -4.5, .02), (.0, -3.75, .12), smooth((f + u) / 110)), mixv((0, 2.2, .42), (0, 2.2, .52), smooth((f + u) / 110)), fov=36, aperture=.030, focus=5.4)
        a, c = render(wl, cam, lambda u: [PJ.c(np.array([1., 1., 1.]) * 17)], [mat(base=(.9, .9, .9), vein=0, bump=.25, bumpscale=30, rough=.6, dirt=0, spec=.03)], W, H, NS, seed=f)
        VP, eye = cam(0).matrix(W, H); K, T, B = raster(wl.V, wl.F, VP, W, H); f3 = wl.F[np.maximum(T, 0)]; bb = np.dstack([B, 1 - B.sum(2)]); pos = (wl.V[f3] * bb[..., None]).sum(2); ab = (albedo[f3] * bb[..., None]).sum(2); wob = .03 * np.sin(pos[..., 2] * 9 + t * 5) + .02 * np.sin(pos[..., 0] * 13 - t * 7)
        x_, z_ = pos[..., 0] / (rw / 2), (pos[..., 2] - cz) / (rh / 2); sdf = np.hypot(np.maximum(np.abs(pos[..., 0]) - rw / 2 + .16, 0), np.maximum(np.abs(pos[..., 2] - cz) - rh / 2 + .16, 0)) - .16; edge_ = smooth(.5 - (sdf + wob * .5) / .085); spill = .055 * np.exp(-np.maximum(sdf, 0) / .55)
        hu = ((x_ * .5 + .5) * 539 + pos[..., 1] * 0).astype(np.float32); hv = ((.5 - z_ * .5) * 959).astype(np.float32); fi = min(int(f), len(hands) - 1); sh = cv2.remap(cv2.GaussianBlur(hands[fi], (0, 0), 3.0), hu, hv, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); L_ = (edge_ * (.07 + .93 * sh) + spill) * fl
        g = ab.mean(2, keepdims=True); wall = a * (g * .6 + ab * .4) * 1.55 * L_[..., None] * np.array([.62, .84, 1.12])
        gl = Light((0, 2.0, .9), (0, 0, 0), (1, 1, 1), shadow=False, radius=.9); ha, hc = render(hd, cam, lambda u: [gl.c(np.array([.30, .50, .85]) * 1.5 * fl)], [mat(dirt=.6, rough=.5)], W, H, NS, seed=f); hc = np.maximum(hc, cv2.morphologyEx(hc, cv2.MORPH_CLOSE, np.ones((int(27 * SC) | 1,) * 2, np.uint8))); o = wall * (1 - hc[..., None]) + ha
        qd = project(cam(.2), [(-rw / 2, 2.1, cz + rh / 2), (rw / 2, 2.1, cz + rh / 2), (rw / 2, 2.1, cz - rh / 2), (-rw / 2, 2.1, cz - rh / 2)], W, H); out('D', f, o, hc, dict(quad=qd)); print('D', f, flush=True)

def C1(fr):                                                                  # Zenobia in chains
    m = scan('HosmerHD'); W, H = res(); fire = panel((-.95, -.62, .30), (0, -.1, .06), .16, .16, 2, 2, (1, 1, 1), size=2000, fov=50, pcf=0); rim = panel((.85, .10, .42), (0, -.08, .06), .16, .16, 2, 1, (1, 1, 1), size=1600, fov=50, pcf=0); [l.bake(m) for l in fire + rim]
    for f in fr:
        t = f / 30; cam = lambda u: (lambda k: Cam(mixv((-.27, -1.11, -.01), (-.15, -1.00, -.03), k), mixv((.002, -.1, -.052), (.040, -.1, -.070), k), fov=18.5, aperture=.0045, focus=.97))((f + u) / 48)
        a, c = render(m, cam, lambda u: [l.c(np.array([.62, .80, 1.0]) * .235 * flick(t * 1.6, 3)) for l in fire] + [l.c(np.array([.26, .46, 1.]) * .20) for l in rim], [mat(dirt=.75, vein=.30, bump=.55, bumpscale=330, wrap=.03, rough=.34, spec=.06, aoPow=1.7)], W, H, NS, seed=f); out('C1', f, a, c); print('C1', f, flush=True)

SUN = None
def sun_tex(gain=1.):
    global SUN
    if SUN is None:
        im = cv2.imread(P + 'assets/nasa/sun_cme.jpg').astype(np.float32) / 255; g = im.max(2); ys, xs = np.where(g > .25); cy, cx = 958, 1012; g_ = cv2.GaussianBlur(g, (0, 0), 3); r0 = 760; SUN = (im, r0)
    return SUN

_SH = None
def shards():
    global _SH
    if _SH is None: pl = scan('Plato', 300000); _SH = shatter(pl)
    return _SH
CORE = np.array([0, -.02, .19])
def G(fr):                                                                   # he turns around. the stone starts to go
    j, Sid, piv, r = shards(); W, H = res(); st0 = pose(j, Sid, piv, rots(np.ones((len(piv), 3)), np.zeros(len(piv))), np.zeros((len(piv), 3), np.float32)); J = Mesh.__new__(Mesh); J.__dict__.update(j.__dict__)
    warmL = panel((-.62, -2.1, .55), (0, 0, .15), .5, .5, 3, 3, (1, 1, 1), size=1400, fov=42, pcf=0); coldL = panel((-1.25, 1.15, .55), (0, 0, .2), .4, .4, 2, 2, (1, 1, 1), size=1200, fov=48, pcf=0) + panel((1.25, 1.15, .45), (0, 0, .2), .4, .4, 2, 2, (1, 1, 1), size=1200, fov=48, pcf=0); side = panel((1.5, -.35, .5), (0, 0, .2), .3, .3, 2, 1, (1, 1, 1), size=1200, fov=48, pcf=0)
    for f in fr:
        def yaw(u): return 180 * (1 - smooth((f + u - 16) / 34) ** .9) + 7 * (1 - smooth((f + u - 10) / 40))
        R0 = eul(0, 0, yaw(.25)).astype(np.float32); geoV = lambda u: (lambda Rq: (st0[0] @ Rq.T, st0[1] @ Rq.T))(eul(0, 0, yaw(u)).astype(np.float32)); J.V, J.N = geoV(.25); J.V = np.ascontiguousarray(J.V); J.N = np.ascontiguousarray(J.N)
        w = smooth((f - 20) / 28); [l.bake(J) for l in (warmL if w > 0 else []) + coldL + side]
        ck = np.clip((f - 47) / 47, 0, 1); T_ = 1.35 * ck ** 1.5; ht = 1.6 + 9 * ck ** 2.2
        def cam(u): k = smooth((f + u) / 96); e = mixv((.10, -2.45, .17), (.02, -1.86, .19), k); q = max(0, (f - 80) / 16) ** 2 * .006; return Cam(e + np.array([np.sin((f + u) * 2.1), 0, np.cos((f + u) * 2.7)]) * q, (0, 0, .165), fov=27, aperture=.012, focus=float(-e[1] - .24))
        def lt(u): return [l.c(WARM * .80 * w) for l in warmL] + [l.c(np.array([.20, .42, 1.]) * .42 * (1 - .6 * w) * smooth(f / 14)) for l in coldL] + [l.c(np.array([1., .8, .6]) * .45 * w) for l in side]
        a, c = render(J, cam, lt, [mat(dirt=.55, vein=.28, rough=.38, crackW=.0026 + .0034 * ck ** 2, crackT=T_, crackSoft=.10, heat=ht, crackCol=(1., .30, .055))], W, H, NS, seed=f, geo=lambda u: tuple(np.ascontiguousarray(x) for x in geoV(u))); out('G', f, a, c); print('G', f, flush=True)

def ball(R=.150, matid=1):
    s = trimesh.creation.icosphere(4, R); return Mesh(np.asarray(s.vertices) + CORE, np.asarray(s.faces), matid=matid)
def boomset():
    j, Sid, piv, r = shards(); b = ball(); m = join([j, b]); n = len(piv); d = piv - CORE; L = np.linalg.norm(d, axis=1); d = d / L[:, None]; sz = np.bincount(Sid, minlength=n) / 1e4; return m, j, b, Sid, piv, n, d, L, sz
def Hx(fr):                                                                  # the drop
    m, j, b, Sid, piv, n, d, L, sz = boomset(); W, H = res(); r = np.random.default_rng(11); ax = r.normal(size=(n, 3)); sp = (1.5 + 1.8 * r.random(n)) / (1 + .22 * sz); d2 = d + r.normal(size=(n, 3)) * .16 + np.array([0, -.10, .10]); spin = r.normal(size=n) * 7.5 / (1 + .3 * sz); im, r0 = sun_tex()
    key = Light((-.62, -2.1, .75), (0, 0, .15), (1, 1, 1), direc=True, shadow=False)
    def tau(f): return .135 * (1 - np.exp(-f / 2.6)) + .0058 * f                # violent, then it hangs in the air
    for f in fr:
        def geo(u): t = tau(f + u); T = d2 * (sp * t * 1.15)[:, None]; T[:, 2] -= .10 * t * t; V, N = pose(j, Sid, piv, rots(ax, spin * t), T.astype(np.float32)); return np.concatenate([V, b.V]), np.concatenate([N, b.N])
        def cam(u): k = (f + u) / 48; sh = .05 * np.exp(-(f + u) / 7); D_ = 1.86 + 1.05 * ease_out((f + u) / 13, 2.5) - 1.72 * ease_in((f + u - 13) / 35, 2.4); e = np.array([.0, -D_, .19]); return Cam(e + np.array([np.sin(f * 3.1 + u), 0, np.cos(f * 2.3 + u)]) * sh, CORE + np.array([np.sin(f * 1.7), 0, np.cos(f * 2.9)]) * sh * .5, fov=27, roll=.10 * k + .06 * np.exp(-f / 8) * np.sin(f * 1.9), aperture=.016, focus=float(D_ - .1))
        core = CLight(); l = Light(CORE, CORE + np.array([0, 0, 1.]), FIRE, shadow=False, radius=.16)
        a, c, mk = render(m, cam, lambda u: [l.c(1.9 * (1 + 2.2 * np.exp(-f / 5))), key.c(WARM * .42)], [mat(dirt=.5, vein=.28, crackW=.009, crackT=2, heat=1.6 * np.exp(-f / 9) + .15, innerHeat=1.5 * np.exp(-f / 22) + .5, crackCol=(1., .30, .055)), mat(emit=(3., 1.6, .5))], W, H, NS * 2 if f < 12 else NS, seed=f, shutter=.7, geo=geo, maskmat=[1]); out('H', f, a, c, dict(mask=(mk * 255).astype(np.uint8), core=project(cam(.35), [CORE, CORE + np.array([.150, 0, 0])], W, H))); print('H', f, flush=True)

def asm_state(f, n, d, L, sz, seed=23):
    r = np.random.default_rng(seed); ax = r.normal(size=(n, 3)); order = np.argsort(np.argsort(-(d[:, 1] * -1.0) + r.normal(size=n) * .55 + .5 * (d[:, 2] < -.3))) / n        # face pieces last
    t1 = 26 + 92 * order ** .85; dur = 34 + 18 * r.random(n); return r, ax, t1, dur
def Ix(fr):                                                                  # you become what you lock in to
    m, j, b, Sid, piv, n, d, L, sz = boomset(); W, H = res(); r, ax, t1, dur = asm_state(0, n, d, L, sz); far = (.22 + .85 * r.random(n) ** 1.3); spin = r.normal(size=n) * 2.6; sw = 1.2 + .8 * r.random(n); key = panel((-.75, -2.0, .85), (0, 0, .15), .5, .5, 2, 2, (1, 1, 1), size=1200, fov=46, pcf=0); rim = panel((.9, 1.3, .7), (0, 0, .2), .4, .4, 2, 1, (1, 1, 1), size=1000, fov=50, pcf=0); J = Mesh.__new__(Mesh); J.__dict__.update(j.__dict__)
    for f in fr:
        def geo(u, ball_=True):
            q = np.clip((f + u - (t1 - dur)) / dur, 0, 1); e = 1 - q ** 2.6 * (1 - .0 * q); e = np.where(q >= 1, 0, 1 - (q ** 3 * (4 - 3 * q)))      # accelerate home, no overshoot
            drift = (f + u) * .0016; T = d * (far * e)[:, None] * (.86 + .14 * np.cos(drift)); a = sw * e * .8; c, s = np.cos(a), np.sin(a); off = piv - CORE + T; T2 = np.stack([off[:, 0] * c - off[:, 1] * s, off[:, 0] * s + off[:, 1] * c, off[:, 2] + .10 * e * np.sin(ax[:, 2] * 3 + (f + u) * .03)], 1) - (piv - CORE); V, N = pose(j, Sid, piv, rots(ax, spin * e + (e > 0) * (f + u) * .004 * ax[:, 0]), T2.astype(np.float32)); return (np.ascontiguousarray(np.concatenate([V, b.V])), np.ascontiguousarray(np.concatenate([N, b.N]))) if ball_ else (V, N)
        J.V, J.N = geo(.25, False); [l.bake(J) for l in key + rim]; k0 = f / 144; lockf = np.clip((f - 118) / 4, 0, 1); cool = np.exp(-np.clip(f - 121, 0, None) / 10)
        def cam(u): k = smooth((f + u) / 122); k2 = smooth((f + u - 118) / 26); an = np.radians(-38 * (1 - k)); D = 2.75 - .62 * k - .62 * k2; q = .014 * np.exp(-max(0, f - 120) / 3.) * (f >= 120); return Cam(np.array([np.sin(an) * D + q * np.sin(f * 4.), -np.cos(an) * D, .10 + .10 * k + q]), mixv((0, 0, .14), (0, 0, .20), k2), fov=27, aperture=.020 * (1 - .5 * k), focus=float(D - .22 * k))
        l = Light(CORE, CORE + np.array([0, 0, 1.]), FIRE, shadow=False, radius=.16); w = .30 + .55 * smooth(f / 110)
        a, c, mk = render(m, cam, lambda u: [l.c(1.25 * (1 - lockf) * (1 - .72 * smooth((f - 40) / 70)))] + [q.c(WARM * .85 * w) for q in key] + [q.c(np.array([1, .78, .58]) * .75) for q in rim], [mat(dirt=.5, vein=.26, rough=.36, crackW=.0040 + .0014 * lockf * cool, crackT=3, heat=(.8 + .5 * k0) * (1 - lockf) + 8.5 * lockf * cool + .42, innerHeat=1.15, crackCol=(1., .36, .07), goldMix=float(.4 + .6 * lockf)), mat(emit=(3.2, 1.7, .55))], W, H, NS, seed=f, shutter=.6, geo=geo, maskmat=[1]); out('I', f, a, c, dict(mask=(mk * 255).astype(np.uint8), core=project(cam(.3), [CORE, CORE + np.array([.150, 0, 0])], W, H))); print('I', f, flush=True)

def K1(fr):                                                                  # whole again, gold in the cracks, facing the light
    j, Sid, piv, r = shards(); W, H = res(); sunL = panel((-1.05, -1.7, 1.05), (0, 0, .15), .4, .4, 3, 3, (1, 1, 1), size=1600, fov=46, pcf=0); rim = panel((1.0, .9, .6), (0, 0, .2), .3, .3, 2, 1, (1, 1, 1), size=1200, fov=50, pcf=0); Rq = eul(-7, 0, 0).astype(np.float32); J = Mesh.__new__(Mesh); J.__dict__.update(j.__dict__); J.V = np.ascontiguousarray(j.V @ Rq.T); J.N = np.ascontiguousarray(j.N @ Rq.T); [l.bake(J) for l in sunL + rim]
    for f in fr:
        cam = lambda u: (lambda k: Cam(mixv((.42, -1.86, .10), (.30, -1.70, .12), k), mixv((.0, 0, .17), (0, 0, .18), k), fov=27, aperture=.012, focus=1.55))((f + u) / 60); w = ease_out((f + 4) / 40, 2)
        a, c = render(J, cam, lambda u: [l.c(WARM * 1.30 * w) for l in sunL] + [l.c(np.array([1., .72, .48]) * .8) for l in rim], [mat(dirt=.5, vein=.26, rough=.34, spec=.055, crackW=.0040, crackT=3, heat=.55, crackCol=(1., .46, .12), goldMix=1.)], W, H, NS, seed=f); out('K', f, a, c); print('K', f, flush=True)

def insert(tag, name, fr, cam, lights, mats=None, faces=None, prep=None):
    m = scan(name, faces); prep and prep(m); W, H = res(); L = lights(); [l.bake(m) for l, _ in L]
    for f in fr: a, c = render(m, lambda u: cam(f + u), lambda u: [l.c(np.asarray(k(f))) for l, k in L], mats or [mat(dirt=.6, vein=.26, rough=.36, spec=.06)], W, H, NS, seed=f, shutter=.6); out(tag, f, a, c); print(tag, f, flush=True)
def strobe(col, g, ph=0, per=6): return lambda f: np.asarray(col) * g * (.25 + .95 * np.exp(-(((f + ph) % per) / 2.2)))
def heart(m): top = m.V[m.V[:, 2] > m.V[:, 2].max() - .030].mean(0) - np.array([0, 0, .006]); d = np.linalg.norm(m.V - top, axis=1); m.A[:, 1] = np.where(d < .034, 0, 9); m.A[:, 2] = 0
def J1(fr):                                                                  # the dead man offers his heart
    insert('J1', 'Le_Transi_De_Rene_De_Chalon', fr, lambda f: (lambda a: Cam((np.sin(a) * 1.55, -np.cos(a) * 1.55, -.02 + .004 * f), (.02, 0, .235), fov=28, aperture=.006, focus=1.5, roll=-.04))(np.radians(24 - 1.1 * f)), lambda: [(l, strobe((1, .86, .72), 1.0)) for l in panel((-.9, -.5, .9), (0, 0, .25), .2, .2, 2, 1, (1, 1, 1), size=1400, fov=50, pcf=0)] + [(l, strobe((1, 1, 1), .8, 3)) for l in panel((.9, .5, .5), (0, 0, .25), .2, .2, 2, 1, (1, 1, 1), size=1400, fov=50, pcf=0)], [mat(dirt=.6, vein=.26, rough=.36, spec=.06, crackW=.01, crackT=2, heat=2.6, crackCol=(1., .26, .05))], prep=heart)
def J2(fr):                                                                  # Hermes laces up
    insert('J2', 'hermesHD', fr, lambda f: (lambda a: Cam((np.sin(a) * 1.7, -np.cos(a) * 1.7, -.05), (-.125 + .001 * f, .0, -.185 + .001 * f), fov=17.5 - .10 * f, aperture=.006, focus=1.62))(np.radians(-26 + 1.2 * f)), lambda: [(l, strobe((1, .88, .74), 1.1)) for l in panel((-1., -.9, .8), (0, 0, .0), .25, .25, 2, 2, (1, 1, 1), size=1400, fov=50, pcf=0)] + [(l, strobe((1, 1, 1), .9, 3)) for l in panel((1.1, .6, .5), (0, 0, 0), .2, .2, 2, 1, (1, 1, 1), size=1400, fov=50, pcf=0)])
def J3(fr):                                                                  # Horse
    insert('J3', 'Horse_Head', fr, lambda f: (lambda a: Cam((np.sin(a) * 2.1, -np.cos(a) * 2.1, -.05), (.20, 0, -.02), fov=37 - .25 * f, aperture=.010, focus=1.9))(np.radians(-14 + 1.2 * f)), lambda: [(l, strobe((1, .88, .74), 1.3)) for l in panel((-1.2, -.6, 1.), (0, 0, .0), .25, .25, 2, 2, (1, 1, 1), size=1400, fov=50, pcf=0)] + [(l, strobe((1, 1, 1), 1.0, 3)) for l in panel((1.0, .9, .2), (0, 0, 0), .2, .2, 2, 1, (1, 1, 1), size=1400, fov=50, pcf=0)])

def HT(fr):
    ty = head_types(36000); W, H = res(); ms = [h.moved(np.eye(3), ((i - 3) * .9, 0, 0)) for i, h in enumerate(ty)]; m = join(ms)
    for f in fr: a, c = render(m, lambda u: Cam((0, -9, .4), (0, 0, 0), fov=44), lambda u: [Light((-3, -9, 5), (0, 0, 0), (1, 1, 1), direc=True, shadow=False).c(1.)], [mat()], H, W // 2, 4); out('HT', f, a, c)

if __name__ == '__main__':
    s = sys.argv[1]; q = [int(x) for x in sys.argv[2].split(':')]; fr = range(q[0], q[1], q[2] if len(q) > 2 else 1)
    if len(sys.argv) > 3: SC = float(sys.argv[3])
    if len(sys.argv) > 4: NS = int(sys.argv[4])
    t0 = time.time(); globals()[s](fr); print(s, 'done', round(time.time() - t0, 1), 's')
