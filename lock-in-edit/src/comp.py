"""LOCK IN - the cut. comp.py <f0> <f1> <out.mp4>  |  comp.py still <frames...>"""
import sys, subprocess, json; sys.path.insert(0, '/tmp/claude-0/s/186910648072/scratchpad/src')
from fxlib import *; from tl import *; import circ; from drop import DROP; from feed import clip
FIN = P + 'render/' + os.environ.get('R3D_IN', 'final') + '/'
IVORY = np.float32([.945, .925, .880])
def env(f, hits, dec): return sum(w * np.exp(-(f - h) / dec) for h, w in hits if h <= f < h + dec * 7)
DH = drop_hits(); KH = [(h, w) for h, w, k in DH if k == 'k']; SH = [(h, w) for h, w, k in DH if k == 's']
BIG_ = [(bar(DROP1), 2.6), (bar(16), 1.4), (bar(18), 1.2), (bar(20), 1.1), (bar(24, 2), 1.6), (bar(DROP2), 1.8), (bar(27), 1.1), (bar(29), 1.1), (SLAM, 2.0)]
CC = circle_cuts()

_c3 = {}
def load3(s, i):
    n = len([x for x in os.listdir(FIN + s) if x.endswith('.npz')]) if (s, 'n') not in _c3 else _c3[(s, 'n')]; _c3[(s, 'n')] = n; p = FIN + f'{s}/{i:04d}.npz'
    if not os.path.exists(p): q = sorted(int(x[:4]) for x in os.listdir(FIN + s) if x.endswith('.npz')); j = min(q, key=lambda k: abs(k - i)); p = FIN + f'{s}/{j:04d}.npz'
    z = np.load(p); r = {k: z[k] for k in z.files}; r['rgb'] = r['rgb'].astype(np.float32);
    if r['rgb'].shape[0] != H: k = H / r['rgb'].shape[0]; r['rgb'] = cv2.resize(r['rgb'], (W, H)); [r.__setitem__(q, cv2.resize(r[q], (W, H))) for q in ('cov', 'mask') if q in r and r[q].ndim == 2]; [r.__setitem__(q, r[q] * k) for q in ('quad', 'core') if q in r]
    return r
_cl = {}
def vid(key, f, path, t0, n, speed=1., cx=.5, cy=.5, zoom=1.):
    """frame f of a cropped clip, whole shot decoded once then dropped"""
    if key not in _cl:
        if len(_cl) > 5: _cl.pop(next(iter(_cl)))
        _cl[key] = clip(A + path, t0, n, W, H, 30, cx, cy, zoom, speed)
    a = _cl[key]; return lin(a[min(max(int(f), 0), len(a) - 1)])

# ================= atmosphere
def dust(x, f, n=70, seed=0, col=(.55, .75, 1.), amt=1., vy=-.35, spread=1.):
    r = np.random.default_rng(seed); b = np.zeros((H // 2, W // 2), np.float32); px = r.random(n) * W / 2; py = r.random(n) * H / 2; sz = .8 + r.random(n) ** 4 * 7; vx = r.normal(size=n) * .22; v = vy * (.4 + r.random(n)); ph = r.random(n) * 6.28; sp = .03 + .05 * r.random(n)
    for i in range(n):
        X = (px[i] + vx[i] * f + 6 * np.sin(f * .02 + ph[i])) % (W / 2); Y = (py[i] + v[i] * f) % (H / 2); a = (.35 + .65 * np.sin(f * sp[i] + ph[i]) ** 2) / (1 + sz[i] * .55); cv2.circle(b, (int(X * 16), int(Y * 16)), int(sz[i] * 16), float(a), -1, cv2.LINE_AA, 4)
    b = cv2.GaussianBlur(b, (0, 0), 1.3); return x + cv2.resize(b, (W, H))[..., None] * np.float32(col) * .11 * amt
def embers(x, f, n=160, seed=1, cx=540, cy=900, speed=26., life=46, grav=-.05, amt=1., t0=0., decay=.93, ring=30):
    r = np.random.default_rng(seed); b = np.zeros((H // 2, W // 2), np.float32); an = r.random(n) * 6.283; s0 = speed * (.15 + r.random(n) ** 1.6); q = f - t0 - r.random(n) * 3; sz = 1 + r.random(n) ** 3 * 3.2; w = r.normal(size=n) * .06
    D = lambda q_: s0 * (1 - decay ** q_) / (1 - decay)
    for i in range(n):
        if q[i] <= 0 or q[i] > life * (.5 + .5 * ((i * .618) % 1)): continue
        d1, d0 = D(q[i])[i] + ring, D(max(q[i] - .8, 0))[i] + ring; a1 = an[i] + w[i] * np.sin(q[i] * .1); g = grav * q[i] ** 2; k = (1 - q[i] / life) ** .7
        cv2.line(b, (int((cx + np.cos(a1) * d0) * 4), int((cy + np.sin(a1) * d0 + g) * 4)), (int((cx + np.cos(a1) * d1) * 4), int((cy + np.sin(a1) * d1 + g) * 4)), float(k), max(1, int(sz[i])), cv2.LINE_AA, 3)
    b = cv2.GaussianBlur(b, (0, 0), 1.0) * 1.7 + cv2.GaussianBlur(b, (0, 0), 3.2) * 1.1; return x + cv2.resize(b, (W, H), interpolation=cv2.INTER_CUBIC)[..., None] * np.float32([3.0, 1.0, .18]) * amt
def shock(x, f, cx=540, cy=900, v=125., amp=46., w=120., n=9):
    if not 0 <= f < n: return x
    r = RAD if (cx, cy) == (540, 900) else np.hypot(_x() - cx, _y() - cy); R = 80 + v * f; k = np.exp(-((r - R) / w) ** 2) * amp * (1 - f / n); q = 1 - k / np.maximum(r, 1); return cv2.remap(x, (cx + (_x() - cx) * q).astype(np.float32), (cy + (_y() - cy) * q).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)
import fxlib
def _x(): return fxlib._xx
def _y(): return fxlib._yy
def ring(x, R=400., w=3.4, a=1., col=(1., .96, .9), gain=1.5, cx=540., cy=900.): m = ringmask(R, w, cx, cy)[..., None] * a; return x * (1 - m) + np.float32(col) * gain * m

# ================= the sun that lives inside
_sun = {}
def suntex():
    if 't' not in _sun: im = cv2.imread(A + 'nasa/sun_cme.jpg'); im = lin(im); im = im ** .92 * np.float32([1.5, 1.35, 1.1]); _sun['t'] = im
    return _sun['t']
def sun_at(cx, cy, R, f, gain=1., ck=1.):
    t = suntex(); s = R / 806.; a = f * .0022; c, d = np.cos(a) * s, np.sin(a) * s; o = warpM(t, [[c, -d, cx - c * 1025 + d * 985], [d, c, cy - d * 1025 - c * 985]], cv2.BORDER_CONSTANT); r = np.hypot(_x() - cx, _y() - cy) / max(R, 1)
    core = np.exp(-(r / .72) ** 2)[..., None] * np.float32([1.15, .52, .10]); limb = np.clip(1 - r, 0, 1)[..., None] ** .35; cor = np.exp(-np.maximum(r - .98, 0) * 2.6)[..., None] * np.float32([.95, .26, .05]) * (r > .97)[..., None]; cor2 = np.exp(-np.maximum(r - .9, 0) * .95)[..., None] * np.float32([.22, .05, .010])
    return (o * (1.15 + .1 * np.sin(f * .31)) * np.clip((1.075 - r) / .06, 0, 1)[..., None] + core * limb * .85 * ck + cor * .55 + cor2) * gain

# ================= section renderers: f is the absolute frame
def phone_quad(f):
    from r3d import Cam, project, mixv, smooth, basis
    pos = np.array([.0, -.64, -.13]); Rb = basis(np.array([0, -.10, .17]) - pos); q = pos - Rb[:, 1] * .010; k = smooth((f + .25) / 58); cam = Cam(mixv((.64, -2.35, -.20), (.50, -2.02, -.14), k), mixv((0, -.12, .075), (0, -.12, .115), k), fov=29.5)
    return project(cam, [q + Rb @ np.array([a, 0, b]) for a, b in ((.079, .1625), (-.079, .1625), (-.079, -.1625), (.079, -.1625))], W, H)
def s_plato(f):
    z = load3('A1', f); x = z['rgb'] * 1.18; m = np.zeros((H, W), np.float32); cv2.fillConvexPoly(m, phone_quad(f).astype(np.int32), 1.); m = cv2.GaussianBlur(cv2.dilate(m, np.ones((31, 31), np.uint8)), (0, 0), 7)[..., None]; x = x * (1 - m) + cv2.GaussianBlur(x, (0, 0), 6.5) * m; k = [1.30, .50, 1.18, .88][f] if f < 4 else 1.; x = dust(x, f, 60, 1, amt=.8); return x * k
def feedstrip():
    if 'fs' not in _sun:
        src = [('mk/4401.mp4', 3, .5), ('mk/4390.mp4', 1, .5), ('mk/4064.mp4', 2, .5) if os.path.exists(A + 'mk/4064.mp4') else ('mkr/28616.mp4', 1, .5), ('mk/52304.mp4', 3, .5), ('mkr/28616.mp4', 2, .4), ('mk/744.mp4', 2, .5), ('mk/4154.mp4', 1, .5), ('mk/49846.mp4', 3, .5)]
        _sun['fs'] = np.concatenate([clip(A + p, t, 1, 300, 632, 30, c)[0] for p, t, c in src])
    return _sun['fs']
def s_over(f):                                                            # over the shoulder, feed on the glass
    from shots import feed_scroll
    z = load3('A2', f - 48); x = z['rgb'] * 1.25; s = feed_scroll(f / 30) % 7; st = feedstrip(); y = int(s * 632); fr = lin(st[y:y + 632]); q = z['quad'].astype(np.float32); M = cv2.getPerspectiveTransform(np.float32([[0, 0], [300, 0], [300, 632], [0, 632]]), q); g = cv2.warpPerspective(fr, M, (W, H), flags=cv2.INTER_AREA); m = (z['mask'].astype(np.float32) / 255)[..., None]
    x = x * (1 - m) + (g * np.float32([1.15, 1.5, 1.9]) * 1.25 + .05) * m; return dust(x, f, 60, 1, amt=.8)
def s_crowd(f):
    x = load3('B', f - 96)['rgb'] * 1.25; m = ss((820 - _y()) / 420)[..., None] * float(ss((f - 98) / 14)); x = x * (1 - m) + cv2.GaussianBlur(x, (0, 0), 3.4) * m; return dust(x, f, 90, 2, amt=1.)
def s_chain(f): x = load3('C1', f - 192)['rgb'] * 1.55; return dust(x, f, 70, 3, amt=1.1)
def s_wall(f): x = load3('D', f - 240)['rgb'] * 1.35; return dust(x, f, 110, 4, amt=1.2)

def rrect(x0, y0, x1, y1, r, soft=1.5): d = np.hypot(np.maximum(np.maximum(x0 + r - _x(), _x() - x1 + r), 0), np.maximum(np.maximum(y0 + r - _y(), _y() - y1 + r), 0)) - r; return np.clip(.5 - d / soft, 0, 1)
def s_pocket(f):                                                          # the wall folds itself into a phone
    i = f - 336
    if i < 24:
        z = load3('D', 96); q = z['quad'].astype(np.float32); k = eo(i / 13, 3.2) if i else 0.; w, h = 372., 372 / .5625; bz = (6 * np.sin(i * 2.9) if (1 <= i <= 6 or 9 <= i <= 14) else 0.); t = np.float32([[540 - w / 2, 900 - h / 2], [540 + w / 2, 900 - h / 2], [540 + w / 2, 900 + h / 2], [540 - w / 2, 900 + h / 2]]) + np.float32([bz, 0]); d = np.float32(q * (1 - k) + t * k)
        x = z['rgb'] * 1.35; inner = cv2.warpPerspective(x, cv2.getPerspectiveTransform(q, d), (W, H), flags=cv2.INTER_AREA); x0, y0 = d.min(0); x1, y1 = d.max(0); r = 46 * k; m = rrect(x0, y0, x1, y1, r)[..., None]
        if i >= 16:                                                       # and the shadows become a feed
            s = eo((i - 16) / 6); st = feedstrip(); yy = int(s * 632); fr = lin(np.concatenate([np.zeros((632, 300, 3), np.uint8), st[:632 * 2]])[yy:yy + 632]); g = cv2.warpPerspective(fr, cv2.getPerspectiveTransform(np.float32([[0, 0], [300, 0], [300, 632], [0, 632]]), d), (W, H), flags=cv2.INTER_LINEAR); sh = warpM(inner, [[1, 0, 0], [0, 1, -s * (y1 - y0)]]); inner = sh * (1 - s) + g_cold(g, .5) * 1.5
        o = x * (1 - ss(k * 1.6)) * (1 - m) + inner * (1 + .35 * k) * m; bzl = np.clip(rrect(x0 - 11, y0 - 11, x1 + 11, y1 + 11, r + 11) - m[..., 0], 0, 1)[..., None] * k; o = o * (1 - bzl) + np.float32([.030, .036, .046]) * bzl; gl = cv2.GaussianBlur(small(inner * m, 8), (0, 0), 16); return o + big(gl) * .30 * k * (1 - m)
    S_ = [(24, 12, 'cv/coverr-timelapse-using-social-media-1556.mp4', 2.6, 1.8, .5, .56, 1.2), (36, 16, 'mkr/31413.mp4', 2.0, 1., .40, .44, 1.12), (52, 14, 'mk/39789.mp4', 2.0, 1., .67, .5, 1.05), (66, 14, 'mkr/14771.mp4', 2.0, 1., .66, .5, 1.0), (80, 24, 'mkr/32454.mp4', 3.0, 1., .705, .5, .60)]
    for a, n, p, t, sp, cx, cy, zm in S_:
        if a <= i < a + n or (a == 80 and i >= 80): x = vid(('p', a), i - a, p, t, n, sp, cx, cy, zm); x = zoomrot(x, 1.0 + .0035 * (i - a), cy=900) if a != 80 else zoomrot(x * ss((576 - np.abs(_y() - 960)) / 150)[..., None], 1.06 + .004 * (i - a), dy=-60, border=cv2.BORDER_CONSTANT); return g_cold(x, .30) * (1.75 if a in (24, 80) else 1.25)

AGES = [6, 9, 13, 17, 20, 24, 27, 30, 33, 36, 40, 44, 48, 53, 58, 63, 68, 73, 78, 82]
C_ = 'cv/coverr-'
MOM = [(C_ + 'an-adult-walking-hand-in-hand-with-a-child-at-sunset.mp4', .2, .50, 1.0), (C_ + 'boy-putting-a-star-on-the-christmas-tree-7022.mp4', 13.2, .42, 1.0), (C_ + 'mom-picking-her-daughter-up-and-spinning-her-around-5651.mp4', 8.05, .555, 1.0), (C_ + 'curly-haired-guy-dancing-on-the-beach-1912.mp4', 7.5, .52, 1.0), (C_ + 'friends-laughing-and-looking-at-the-camera-4194.mp4', 3.0, .50, 1.0), (C_ + 'couple-watching-the-sunset-together-4048.mp4', 2.0, .45, 1.0),
       (C_ + 'family-waving-sparklers-around-4496.mp4', 1.0, .55, 1.0), (C_ + 'father-s-hand-on-a-pregnant-stomach-2640.mp4', 1.0, .55, 1.0), (C_ + 'mom-and-daughter-hugging-while-standing-on-a-balcony-811.mp4', 3., .55, 1.0), (C_ + 'family-at-the-lake-7506.mp4', 5., .66, 1.2), ('mk/3128.mp4', 2., .45, 1.), (C_ + 'family-waving-sparklers-around-4496.mp4', 5.2, .45, 1.), (C_ + 'grandfather-and-granddaughter-824.mp4', 3., .55, 1.), ('mk/4119.mp4', 1., .5, 1.) , (C_ + 'couple-watching-the-sunset-together-4048.mp4', 9., .5, 1.), (C_ + 'grandfather-and-granddaughter-824.mp4', 8., .60, 1.1), ('mk/41740.mp4', 2., .5, 1.), (C_ + 'tourist-on-a-mountain-range-9753.mp4', 4., .5, 1.), ('mk/3128.mp4', 9., .45, 1.), ('mk/1594.mp4', 6., .5, 1.)]
def icon_ui(age):
    if ('ui', age) in _sun: return _sun[('ui', age)]
    im = Image.new('L', (W * 2, H * 2), 0); d = ImageDraw.Draw(im); q = 2; x = 978 * q
    def heart(cx, cy, s): d.ellipse((cx - s, cy - s * .8, cx, cy + s * .2), fill=225); d.ellipse((cx, cy - s * .8, cx + s, cy + s * .2), fill=225); d.polygon([(cx - s * .95, cy - s * .10), (cx + s * .95, cy - s * .10), (cx, cy + s * .95)], fill=225)
    heart(x, 1010 * q, 33 * q); d.ellipse((x - 33 * q, 1108 * q, x + 33 * q, 1166 * q), fill=225); d.polygon([(x - 20 * q, 1155 * q), (x + 8 * q, 1163 * q), (x - 26 * q, 1184 * q)], fill=225); d.polygon([(x - 6 * q, 1252 * q), (x + 34 * q, 1286 * q), (x - 6 * q, 1320 * q)], fill=225); d.line([(x - 34 * q, 1306 * q), (x - 30 * q, 1290 * q), (x - 4 * q, 1284 * q)], fill=225, width=11 * q)
    m = np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255; _sun[('ui', age)] = m; return m
def age_mask(f):
    """the counter never moves; only the number does"""
    k = max([i for i, a in enumerate(SWIPES) if a <= f] or [0]); g = (SWIPES[k + 1] if k + 1 < len(SWIPES) else bar(TURN)) - SWIPES[k]; q = eo((f - SWIPES[k] + .6) / min(5., max(1., g * .6)), 3); M = np.zeros((H, W), np.float32); n0, wn, an, pn = glyphs(str(AGES[k]), EXP, 168); put(M, n0, 58 - pn, 1432 - pn + (1 - q) * 46, .35 + .65 * q)
    l, _, _, pl = glyphs('AGE', EXPM, 42); put(M, l, 66 - pl, 1404 - pl, .9); return M
def post(k, f):
    if k < 0: return s_pocket(431)
    p, t, cx, zm = MOM[k]; p = p if os.path.exists(A + p) else 'mk/3128.mp4'; st = SWIPES[k]; n = (SWIPES[k + 1] if k + 1 < len(SWIPES) else bar(TURN)) - st + 9; x = vid(('m', k), f - st + 3, p, t, n, 1., cx, .5, zm); q = k / 19.; x = g_warm(x) * (1 - q) + g_cold(x, .45) * q; return x * (1 - .45 * ss((_y() - 1250) / 650))[..., None]
def scroll(f):
    s = 0.
    for i, a in enumerate(SWIPES): g = (SWIPES[i + 1] if i + 1 < len(SWIPES) else bar(TURN)) - a; s += eo((f - a) / max(1.4, min(9., g * .95)), 3.4)
    return s
def s_stolen(f):
    s0, s1 = scroll(f - .25), scroll(f + .45); s = .5 * (s0 + s1); gap = 26; HH = H + gap; k = int(np.floor(s)); y = int(round((s - k) * HH)); o = np.zeros((H, W, 3), np.float32); d = abs(s1 - s0) * HH
    for q, y0 in ((k - 1, -y), (k, HH - y)):
        if y0 >= H or y0 <= -H: continue
        p = post(q, f) if q < 20 else np.zeros((H, W, 3), np.float32); a, b = max(0, y0), min(H, y0 + H); o[a:b] = p[a - y0:b - y0]
    if d > 3: n = int(min(d, 1500)) | 1; o = cv2.blur(o, (1, n), borderType=cv2.BORDER_REFLECT); o = cv2.blur(o, (1, max(3, n // 4) | 1), borderType=cv2.BORDER_REFLECT)
    if f >= SWIPES[0]: m = np.maximum(age_mask(f), icon_ui(0) * .92 * ss((f - 432) / 5)); g = cv2.GaussianBlur(small(m, 4), (0, 0), 4); o = o * (1 - .50 * np.clip(big(g) * 1.6, 0, 1))[..., None]; o = o * (1 - m[..., None]) + m[..., None] * 2.4
    return o

def s_turn(f):
    i = f - 576; x = load3('G', i)['rgb'] * np.float32([1.24, 1.29, 1.36]); x = np.where(x < 1.2, np.maximum(x, 0) ** 1.14, x); h = ss((i - 48) / 40)
    x = x * (1 - .38 * h * np.clip(1.2 - lum(x), 0, 1)[..., None])
    if i > 48: w_ = ei((i - 88) / 7, 2.); x = rays(x, 540, 830, .05 + .15 * h ** 1.5 + .12 * w_, thr=2.0 - .6 * h, L=.42 + .25 * h, tint=(1., .36, .085)); x = x * (1 + .35 * w_)
    if i < 11: x = x + (age_mask(575) * (1 - ss((i - 3) / 7)) * 1.5)[..., None]                       # 82. then nothing.
    return dust(x, f, 90, 5, col=(1., .85, .7), amt=.4 + 1.2 * ss((i - 20) / 30))
def s_drop(f):
    i = f - 672; z = load3('H', i); x = np.maximum(z['rgb'], 0) ** 1.22 * .62; m = z['mask'].astype(np.float32) / 255; cv_ = z['cov'].astype(np.float32) / 255; (cx, cy), (ex, ey) = z['core']; R = np.hypot(ex - cx, ey - cy); k0 = min(1.066, 401. / R); R *= k0
    if k0 < 1.06: e = np.clip(np.minimum(np.minimum(_x(), W - 1 - _x()), np.minimum(_y(), H - 1 - _y())) / 90, 0, 1); x = x * e[..., None]; cv_ = cv_ * e
    q = lambda a: zoomrot(a, k0, 0, 540 - cx, 900 - cy, cx=cx, cy=cy, border=cv2.BORDER_CONSTANT); x = q(x); m = q(m)[..., None]; cv_ = q(cv_)[..., None]; s = sun_at(540, 900, R, f, .92, .42); x = x * (1 - m) + s * m + s * (1 - cv_)
    x = rays(x, 540, 900, .20 * np.exp(-i / 16) + .085, thr=1.15, L=.6, tint=(1., .36, .085))
    if i < 20: b = vid('fb', i, 'mkr/48288.mp4', .10, 22, 1.35, .5, .5, 1.); x = x + g_ember(b, 0, .75) * np.exp(-i / 6.) * .8
    x = embers(x, f, 340, 3, t0=671, speed=40, life=56, amt=.9, ring=max(60, R * .95)); x = shock(x, i); k = ss((i - 34) / 12); return ring(x, 400 + (1 - k) * 260, 3.4, k)
def s_mont(f):
    for f0, n, src, t, sp, cx, cy, zm, g in DROP:
        if f0 <= f < f0 + n: break
    i = f - f0
    if src[:2] == '3d': x = load3(src[3:], i + (2 if src != '3d:J1' else 4))['rgb'] * 1.35; x = zoomrot(x, 1.02 + .004 * i, border=cv2.BORDER_CONSTANT)
    else:
        x = vid(('d', f0), i, src, t, n, sp, cx, cy, zm); x = zoomrot(x, 1. + .0055 * i, cy=900)
        x = g_bw(x, 1.32) if g == 'bw' else (g_cold(x, .22) * 1.35 if g == 'cold' else g_ember(x, .10, 1.5))
    if f >= 1032: q = ei((f - 1032) / 23, 2.2); x = x * (1 + 2.4 * q) + np.float32([1.6, 1.1, .7]) * q ** 3 * 3; x = rays(x, 540, 900, .35, thr=1.0, L=.5)
    p = env(f, KH, 3.); return ring(x, 400 * (1 + .035 * p), 3.4 + 4.5 * p, .92)
def s_break(f):
    i = f - 1056; z = load3('I', i); x = z['rgb'] * 1.10; m = (z['mask'].astype(np.float32) / 255)[..., None]; cv_ = (z['cov'].astype(np.float32) / 255)[..., None]; (cx, cy), (ex, ey) = z['core']; R = np.hypot(ex - cx, ey - cy); sh = 1 - ss((i - 60) / 55) * .9; R = R / np.cos(np.radians(38 * (1 - ss((i + .3) / 122)))); s = sun_at(cx, cy, R, f, .92, .42)
    x = x * (1 - m) + s * m + s * (1 - cv_) * (1. if i < 60 else sh); x = rays(x, cx, cy, .13 * sh + .26 * np.exp(-max(0, i - 119) / 9) * (i >= 119), thr=1.15, L=.5, tint=(1., .38, .09)); x = embers(x, f, 90, 8, cx=cx, cy=cy, t0=1056 + (i // 48) * 48, speed=9, life=60, amt=.5 * (1 - ss((i - 70) / 30)), decay=.97, ring=R * 1.04)
    if i >= 119: x = embers(x, f, 240, 9, cx=cx, cy=cy - 40, t0=1175, speed=30, life=34, amt=.9, ring=190)
    if i < 14: x = x * (1 + 6. * np.exp(-i / 2.6)) + np.float32([4., 3.0, 2.2]) * np.exp(-i / .95)
    return dust(x, f, 80, 6, col=(1., .8, .6), amt=1.)

ORDER = ['eye_green', 'sun', 'hurricane', 'bh', 'moon', 'hoop', 'clock', 'sun_cme', 'eclipse', 'mandala', 'watch', 'bh2', 'eye_blue', 'helix', 'tunnel', 'earth', 'warp', 'sun', 'eye_brown', 'diamond', 'bh', 'window', 'helix2', 'sun_cme', 'moon2', 'eye_dark', 'mandala', 'clock', 'sun', 'eye_green', 'eclipse', 'bh', 'eye_blue', 'sun_cme', 'watch', 'sun', 'eye_brown', 'bh', 'eclipse', 'sun_cme', 'eye_brown', 'sun', 'bh2', 'eye_dark', 'sun', 'eye_brown', 'sun_cme', 'eye_blue']
_ci = {}
def circ_frame(k, i, n, R, rot):
    p, t, cx, cy, r, sp, g, w = circ.S[k]
    if p.endswith('.jpg'): im, q = circ.still(p, r); cx, cy, r = cx * q, cy * q, r * q
    else:
        if (k, n) not in _ci:
            if len(_ci) > 4: _ci.pop(next(iter(_ci)))
            c = cv2.VideoCapture(A + p); fps = c.get(5); c.set(0, t * 1000); fr = []; need = int(n / 30 * fps * sp) + 2
            for _ in range(need):
                ok, im = c.read()
                if not ok: break
                fr.append(im)
            _ci[(k, n)] = (fr, fps)
        fr, fps = _ci[(k, n)]; im = fr[min(int(i / 30 * fps * sp), len(fr) - 1)]
    h, wd = im.shape[:2]; e = max(8, int(min(h, wd) * .10)); fy = np.minimum(np.arange(h), np.arange(h)[::-1]) / e; fx = np.minimum(np.arange(wd), np.arange(wd)[::-1]) / e; m = (ss(np.clip(fy, 0, 1))[:, None] * ss(np.clip(fx, 0, 1))[None]).astype(np.float32); s = R / r; a = np.radians(rot); c, d = np.cos(a) * s, np.sin(a) * s; M = np.float32([[c, -d, 540 - c * cx + d * cy], [d, c, 900 - d * cx - c * cy]])
    o = lin(cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_AREA if s < .6 else cv2.INTER_CUBIC)); full = s * h > H * 1.04; mm = cv2.warpAffine(m, M, (W, H)) if not full else 1.
    o = o * (mm[..., None] if not full else 1.); return g_bw(o, 1.35) if g == 'bw' else (g_iris(o) * 1.25 if g == 'iris' else (o ** 1.05 * np.float32([1.7, 1.25, .95]) if k in ('sun', 'sun_cme', 'bh', 'bh2') else g_ember(np.maximum(o - .022, 0), .12, 1.75)))
def even(x, target, k):
    """pull a frame's overall brightness toward a target, so fast cuts change the picture, not the light level"""
    m = float(np.clip(tone(x[::10, ::10]) ** 2.2, 0, 1).mean()) + 1e-4; return x * float(np.clip((target / m) ** k, .38, 1.9))
def s_circ(f):
    x = s_circ_(f); return even(x, .125 + .05 * ss((f - 1440) / 48), .95 * ss((f - 1386) / 14)) if f > 1386 else x
def s_circ_(f):
    if f >= bar(30, 2): a = min(1., (f - bar(30, 2)) / 10.); q = .30 + .22 * a; p1 = _s_circ(f); p2 = _s_circ(f - 2) if f - 2 >= bar(30, 2) else p1; p3 = _s_circ(f - 1); return p1 * (1 - q) + p3 * q * .6 + p2 * q * .4
    return _s_circ(f)
def _s_circ(f):
    j = max(i for i, c in enumerate(CC) if c <= f); n = (CC[j + 1] if j + 1 < len(CC) else bar(END)) - CC[j]; i = f - CC[j]; k = ORDER[j % len(ORDER)]; g = (f - 1200) / 288.; p = env(f, KH, 3.); R = 400 * (1 + .05 * p) * (1 + .10 * ei(i / max(n, 1), 1.5) * (n >= 12)) ; rot = (f - 1200) * .22 + (j * 37 % 11 - 5) * 1.2
    x = circ_frame(k, i, max(n, 1), R * (1 + .0 * g), rot if 'eye' not in k and k not in ('clock', 'watch', 'hoop', 'tunnel') else (rot - (f - 1200) * .22) * .5)
    if k.startswith('eye'):                                                # the sun is already in the pupil
        q = np.exp(-(RAD / 90.) ** 2)[..., None]; x = x + np.float32([1., .30, .05]) * q * (.5 + .8 * p) * (1 if j > 3 else ss(i / 20))
    x = x * (1 - .55 * ss((RAD - 470) / 620))[..., None]; x = rays(x, 540, 900, .10 + .35 * g ** 2, thr=.9, L=.35 + .3 * g); return ring(x, R, 4 + 6 * p + 5 * g ** 3, 1., gain=1.6 + g)
def s_choose(f):
    i = f - 1488; x = load3('K', i)['rgb'] * 1.22; x = x * ss((i + 1) / 9); return dust(x, f, 110, 7, col=(1., .82, .6), amt=1.2 * ss(i / 14))

# ================= title
def title_geo():
    if 'tg' in _sun: return _sun['tg']
    s0 = 400; f = font(EXP, s0); bb = lambda c: f.getbbox(c); cap = bb('L')[3] - bb('L')[1]; wd = {c: bb(c)[2] - bb(c)[0] for c in 'LCKIN.'}; gp = .062 * s0; tot = wd['L'] + wd['C'] + wd['K'] + cap + 3 * gp; S = int(s0 * 888 / tot); f = font(EXP, S); bb = lambda c: f.getbbox(c); cap = bb('L')[3] - bb('L')[1]; gp = .062 * S; x = 96.; y1 = 900 - cap - .11 * S; y2 = 900 + .11 * S; G = []
    for c in 'LOCK': w = cap if c == 'O' else bb(c)[2] - bb(c)[0]; G.append((c, x, y1, w)); x += w + gp
    x = 96.
    for c in 'IN.': w = bb(c)[2] - bb(c)[0]; G.append((c, x, y2, w)); x += w + gp * (1.0 if c != 'N' else .8)
    _sun['tg'] = (S, cap, G, bb('I')[2] - bb('I')[0]); return _sun['tg']
def letter(c, S):
    if ('L', c, S) in _sun: return _sun[('L', c, S)]
    f = font(EXP, S); b = f.getbbox(c); im = Image.new('L', (b[2] - b[0] + 8, b[3] - b[1] + 8), 0); ImageDraw.Draw(im).text((4 - b[0], 4 - b[1]), c, font=f, fill=255); m = np.asarray(im, np.float32) / 255; _sun[('L', c, S)] = m; return m
def s_title(f):
    """returns linear image and a display-domain type mask"""
    i = f - 1536; S, cap, G, stem = title_geo(); x = np.zeros((H, W, 3), np.float32); T = np.zeros((H, W), np.float32); sl = f - SLAM; O = [g for g in G if g[0] == 'O'][0]; ox, oy = O[1] + cap / 2, O[2] + cap / 2; k = ei(np.clip(i / 24, 0, 1), 2.6) if sl < 0 else 1.; sw = .165 * cap; rr = 400 * (1 - k) + (cap / 2 - sw / 2) * k; cx, cy = 540 * (1 - k) + ox * k, 900 * (1 - k) + oy * k; w = 4.0 * (1 - k) + (sw if sl >= 0 else 8.) * k
    if sl >= 0:                                                            # the sun moves into the O
        ri = cap / 2 - sw; br = 1 + .06 * np.sin(f * .21); s = sun_at(cx, cy, ri * .95, f * 3, (.80 + 2.5 * np.exp(-sl / 6)) * br, .30); d = np.hypot(_x() - cx, _y() - cy); ins = np.clip((ri + 1 - d) / 2, 0, 1)[..., None]; x += s * ins; x += np.float32([1., .30, .06]) * (.30 * np.exp(-d / 95.) + .055 * np.exp(-d / 330.))[..., None] * (br + 1.6 * np.exp(-sl / 8)); x = embers(x, f, 170, 12, cx=cx, cy=cy, t0=SLAM, speed=27, life=70, amt=.9, ring=cap / 2, grav=-.03, decay=.95); 
        for q in range(4): x = embers(x, f, 26, 40 + q, cx=cx, cy=cy, t0=SLAM + 18 + q * 26, speed=5.5, life=80, amt=.55, ring=cap * .3, grav=-.045, decay=.985)
    else: x = embers(x, f, 60, 14, cx=cx, cy=cy, t0=1530, speed=8, life=60, amt=.35, ring=rr)
    T = np.maximum(T, ringmask(rr, w, cx, cy)); dim = .30 if sl < 0 else 1.; idx = 0; rnd = 'ABDEGHKLMNOPRSTUVXZ'
    for c, gx, gy, gw in G:
        if c == 'O': continue
        lk = LETTERS[idx]; idx += 1; q = f - lk; m = letter(c, S); y0 = gy - 4 + (cap - (m.shape[0] - 8) if c == '.' else 0)
        if sl >= 0: put(T, m, gx - 4, y0, 1.)
        elif q >= 0: put(T, m, gx - 4, y0, dim + .7 * np.exp(-q / 2.2))
        else:                                                              # tumblers rolling behind a slot
            bh, bw = int(cap * 1.24), int(gw + 8); buf = np.zeros((bh, bw), np.float32); a = np.clip((i + 8) / 6, 0, 1); n = 6
            for sub in range(n):
                vv = (-q - .5 + sub / n) * .78; n_ = int(np.floor(vv)); fr = vv - n_; tmp = np.zeros_like(buf)
                for d in (-1, 0, 1):
                    j = n_ + d; ch = c if j <= 0 else rnd[(j * 7 + idx * 5) % 19]; mm = letter(ch, S); put(tmp, mm, (bw - mm.shape[1]) / 2, cap * .12 - 4 + (fr - d) * cap * 1.22)
                buf += tmp / n
            e = np.minimum(np.arange(bh), np.arange(bh)[::-1]) / (cap * .16); put(T, buf * ss(np.clip(e, 0, 1))[:, None].astype(np.float32), gx - 4, gy - cap * .12, a * .62)
    if f >= 1602:                                                          # tagline
        t = 'IT STARTS NOW'; ff = font(EXPM, 36); xx = 99.; yy = G[-1][2] + cap + 78
        for j, ch in enumerate(t): a = eo((f - 1602 - j * 1.1) / 12); mm = letter2(ch, 36); put(T, mm, xx, yy + (1 - a) * 12, a * .95); xx += ff.getlength(ch) + 10
    br_ = os.environ.get('BRAND', '')                                      # BRAND="NAME" puts the brand on the end card
    if br_ and f >= 1614:
        ff = font(EXP, 54); xx = 99.; yy = G[-1][2] + cap + 170
        for ch in br_.upper(): mm = glyphs(ch, EXP, 54)[0]; put(T, mm, xx - 40, yy - 40, eo((f - 1614) / 14)); xx += ff.getlength(ch) + 4
    return x, T
def letter2(c, s): m, w, a, p = glyphs(c, EXPM, s); return m[p - 10:, p:p + int(w) + 4] if w > 0 else np.zeros((2, 2), np.float32)

# ================= captions
WD = json.load(open(P + 'audio/vo/full_b1.json')); from vo_mix_cuts import CUTS
def wt(k):
    a, b = CUTS[k]; t0 = dict(VO)[k]; r = [max(w[1], a) for w in WD if w[2] > a + .05 and w[1] < b - .06]; return [(t0 + q - a) * FPS for q in r]
CAPS = [(['already'], ["You\u2019re already", '*locked *in.'], 1475, 96, 50), (['just', 'wrong'], ['Just…', 'to the *wrong *thing.'], 1475, 96, 122), (['plato'], ['Plato said we were', '*prisoners,'], 1475, 96, 196), (['chained'], ['chained in a *cave,'], 1475, 96, 240), (['shadows'], ['watching *shadows', 'on a wall'], 1545, 96, 296), (['life'], ['and calling it *life.'], 1575, 96, 341), (['now'], ['Now…'], 1475, 96, 369), (['pocket'], ['we carry the wall', 'in our *pocket.'], 1475, 96, 432),
        (['short'], ['Life was never *short.'], 850, 100, 479), (['stolen'], ['It was *stolen.'], 850, 118, 516), (['swipe'], ['One swipe', 'at a time.'], 850, 118, 574), (['so', 'turn'], ['So… turn around.'], 1500, 96, 630), (['nomore'], ['No more *shadows.'], 1535, 96, 671), (['become'], ['You become'], 1480, 96, 1200), (['lockinto'], ['', 'what you *lock *in *to.'], 1480, 96, 1200), (['choose'], ['So *choose.'], 1500, 110, 1536)]
def build_caps():
    if 'caps' in _sun: return _sun['caps']
    o = []
    for keys, lines, y, sz, end in CAPS:
        ts = sum([wt(k)[:dict(already=4, just=1, wrong=4, plato=5, chained=4, shadows=5, life=4, now=1, pocket=7, short=4, stolen=3, swipe=5, so=1, turn=2, nomore=3, become=2, lockinto=5, choose=2)[k]] for k in keys], []); ws = []; n = sum(len(l.split()) for l in lines if l)
        if len(ts) < n: ts = ts + [ts[-1] + 4 * (j + 1) for j in range(n - len(ts))]
        q = 0
        for li, l in enumerate(lines):
            if not l: continue
            it = [(w.strip('*'), ITAL if w[0] == '*' else SERIF) for w in l.split()]; sp = font(SERIF, sz).getlength(' ') * .92; W_ = [font(fn, sz).getlength(w) for w, fn in it]; tot = sum(W_) + sp * (len(it) - 1); x = 540 - tot / 2
            for (w, fn), ww in zip(it, W_): ws.append((w, fn, sz, x, y + li * sz * 1.04, ts[q])); x += ww + sp; q += 1
        o.append((min(w[5] for w in ws) - 2, end, ws))
    _sun['caps'] = o; return o
def captions(y, f):
    M = None
    for a, b, ws in build_caps():
        if not a <= f < b: continue
        M = np.zeros((H, W), np.float32) if M is None else M; out_ = np.clip((b - f) / 4, 0, 1)
        for w, fn, sz, x, yy, t in ws:
            k = (f - t + 1.5) / 6
            if k <= 0: continue
            e = eo(k); m, _, asc, pad = glyphs(w, fn, sz); b_ = (1 - e) * 7; m = cv2.GaussianBlur(m, (0, 0), b_) if b_ > .4 else m; put(M, m, x - pad, yy - asc - pad + (1 - e) * 16, e * out_)
    if M is None: return y
    ys, xs = np.where(M[::8, ::8] > 0)
    if len(ys) == 0: return y
    y0, y1 = max(0, ys.min() * 8 - 90), min(H, ys.max() * 8 + 100); m = M[y0:y1]; s = np.clip(cv2.GaussianBlur(m, (0, 0), 16) * 1.5 + cv2.GaussianBlur(m, (0, 0), 4) * .6, 0, 1)[..., None] * .72; y[y0:y1] = y[y0:y1] * (1 - s); m = m[..., None]; y[y0:y1] = y[y0:y1] * (1 - m) + IVORY * m; return y

# ================= drop typography (difference blend)
@functools.lru_cache(200)
def line_w(t, w, stroke=0):
    """Anton line scaled to width w; returns tight mask"""
    f = font(ANTON, 400); L = f.getlength(t); s = max(20, int(400 * w / L)); s = min(s, 2600); f = font(ANTON, s); b = f.getbbox(t, stroke_width=stroke); im = Image.new('L', (b[2] - b[0] + 6, b[3] - b[1] + 6), 0); d = ImageDraw.Draw(im)
    if stroke: d.text((3 - b[0], 3 - b[1]), t, font=f, fill=0, stroke_width=stroke, stroke_fill=255); d.text((3 - b[0], 3 - b[1]), t, font=f, fill=0)
    else: d.text((3 - b[0], 3 - b[1]), t, font=f, fill=255)
    return np.asarray(im, np.float32) / 255
def scaled(m, s): return m if abs(s - 1) < .004 else cv2.resize(m, (max(2, int(m.shape[1] * s)), max(2, int(m.shape[0] * s))), interpolation=cv2.INTER_LINEAR if s > .5 else cv2.INTER_AREA)
def stackmask(ts, w, cy, s=1., gap=34):
    ms = [scaled(line_w(t, w), s) for t in ts]; h = sum(m.shape[0] for m in ms) + gap * s * (len(ms) - 1); M = np.zeros((H, W), np.float32); y = cy - h / 2
    for m in ms: put(M, m, 540 - m.shape[1] / 2, y); y += m.shape[0] + gap * s
    return M
AG = [bar(19, b) for b in range(4)] + [bar(20) + 6 * i for i in range(8)]
def bigtype(f):
    pop = lambda f0, a=.16, n=5: 1 + a * (1 - eo((f - f0) / n, 3))
    if 720 <= f < 744: return stackmask(['THE', 'CAVE'], 985, 905, pop(720) * (1 + .0016 * (f - 720)))
    if 744 <= f < 768: return stackmask(['WAS', 'NEVER'], 985, 905, pop(744) * (1 + .0016 * (f - 744)))
    if 768 <= f < 816:
        i = f - 768; M = np.zeros((H, W), np.float32); m = line_w('LOCKED.', 1000); o = line_w('LOCKED.', 1000, 3); h = m.shape[0] + 40; s = pop(768, .22, 6)
        for k in range(-3, 4):
            q = eo((i - 5 - abs(k) * 2.4) / 6) if k else 1.; mm = scaled(m if k == 0 else o, s if k == 0 else 1.); put(M, mm, 540 - mm.shape[1] / 2, 900 + k * h * (q if k else 1) - mm.shape[0] / 2, (1. if k == 0 else .8 * q))
        return M
    if 816 <= f < 864:                                                     # they scroll: the line itself is a feed
        i = f - 816; m = line_w('THEY SCROLL.', 1000); h = m.shape[0] + 34; M = np.zeros((H, W), np.float32); pos = lambda q: sum(eo((q - b * 12) / 8, 3) * 2 for b in range(4)) + q * .012; a, b = pos(i - .3), pos(i + .3); n = int(np.clip(abs(b - a) * h / 10, 1, 9))
        for j in range(n):
            T_ = np.zeros((H, W), np.float32); s = a + (b - a) * (j + .5) / n
            for k in range(-4, 6): put(T_, m, 540 - m.shape[1] / 2, 900 - m.shape[0] / 2 + (k - (s % 1)) * h)
            M += T_ / n
        return M * (.55 + .45 * np.exp(-((_y() - 900) / 330) ** 2))
    if 864 <= f < 912:                                                     # you build: courses of brick
        i = f - 864; m = line_w('YOU BUILD.', 1000); h = m.shape[0] + 26; M = np.zeros((H, W), np.float32); nrow = int(np.ceil(H / h)); b = i // 12; c = [1, 2, 4, nrow][min(b, 3)]
        for r in range(c):
            st = [0, 12, 24, 24][r] if r < 4 else 36 + (r - 4) * 2; q = eo((i - st) / 5, 2.6)
            if i >= st: put(M, m, 540 - m.shape[1] / 2, H - 24 - (r + 1) * h + 26 - (1 - q) * 420, 1.)
        return M
    if AG[0] <= f < bar(21): j = max(i for i, a in enumerate(AG) if a <= f); return stackmask(['AGAIN.'], 1000, 900, .24 * 1.30 ** j * pop(AG[j], .20, 4)) if j < 9 else stackmask(['AGAIN.'], 2600, 900, .24 * 1.30 ** j * .385 * pop(AG[j], .16, 3))
    return None

SEC = [(0, 48, s_plato), (48, 96, s_over), (96, 192, s_crowd), (192, 240, s_chain), (240, 336, s_wall), (336, 432, s_pocket), (432, 576, s_stolen), (576, 672, s_turn), (672, 720, s_drop), (720, 1056, s_mont), (1056, 1200, s_break), (1200, 1488, s_circ), (1488, 1536, s_choose), (1536, 1681, None)]
IMPACT = {768: 1, 769: 0, 864: 1, 912: 1, 1008: 1, 1200: 0}                # one-frame negatives
def frame(f):
    T = None
    for a, b, fn in SEC:
        if a <= f < b: break
    if fn is None: x, T = s_title(f)
    else: x = fn(f)
    dropping = 672 <= f < 1056 or 1200 <= f < 1488; r = np.random.default_rng(f + 99); e = 0.; z = 1.; ca = .0006; fl = 1.
    if dropping: k, s, B = env(f, KH, 3.2), env(f, SH, 3.), env(f, BIG_, 5.); e = 5.5 * k + 5 * s + 13 * B; z = 1 + .020 * k + .026 * s + .030 * B; ca = .0009 + .0028 * k + .004 * s + .004 * B; fl = 1 + .20 * env(f, KH, 1.5) + .34 * env(f, SH, 1.5) + .75 * min(env(f, BIG_, 1.4), 1.5)
    else:
        B = env(f, BIG_, 5.); e = 14 * B; z = 1 + .03 * B; ca = .0007 + .005 * B; fl = 1 + .7 * min(env(f, BIG_, 1.6), 1.5)
        h = env(f, [(96, .7), (240, .6), (336, .4)], 6.); e += 6 * h; z += .012 * h; ca += .002 * h
        if 650 <= f < 672: q = ((f - 650) / 22) ** 2; e += 7 * q; ca += .003 * q
        if 432 <= f < 576: q = env(f, [(s, 1.) for s in SWIPES], 2.5); ca += .0016 * min(q, 2)
    if e > .3 or z > 1.001: x = zoomrot(x, z + e * .0009, (r.normal() * e * .00028), r.normal() * e * .8, r.normal() * e, cy=900, border=cv2.BORDER_REFLECT_101)
    x = aberr(x, ca); x = bloom(x * fl, .16 if f < 576 else .20, .50 if f < 576 else .62, (.80, .92, 1.1) if f < 432 else (1., .80, .58))
    M = bigtype(f)
    if T is not None and T.max() > 0: g = cv2.GaussianBlur(small(T, 4), (0, 0), 9); sl = f - SLAM; x = x + big(g)[..., None] * np.float32([1., .86, .68]) * (.05 + (.75 * np.exp(-sl / 5) if sl >= 0 else 0))
    y = tone(x * VIG[.6 if f < 1536 else .35])
    w_ = np.clip(y * 4, 0, 1) * (1 - ss((y - .80) / .20)); y = np.clip(y - .055 * np.cos(2 * np.pi * y) * w_, 0, 1)       # film curve: lifted mids, clean blacks, true whites
    if M is not None: m = np.clip(M, 0, 1)[..., None]; hi = np.abs(1. - np.clip(lum(y) * 1.05, 0, 1))[..., None] * IVORY; y = y * (1 - m) + hi * m
    if f in IMPACT: l = lum(y); l = np.clip((l - .32) * 3.2 + .5, 0, 1); l = 1 - l if IMPACT[f] else l; y = np.stack([l, l * .97, l * .92], -1)
    if T is not None: t = np.clip(T, 0, 1)[..., None]; y = y * (1 - t) + IVORY * t
    y = captions(y, f); y = grain(y, f, .021 if f < 1536 else .013)
    if f >= 1668: y = y * (1 - ss((f - 1668) / 11))
    return (np.clip(y, 0, 1)[..., ::-1] * 255 + r.random((H, W, 1)).astype(np.float32) - .0).clip(0, 255).astype(np.uint8)

if __name__ == '__main__':
    if sys.argv[1] == 'still':
        k = float(os.environ.get('K', '.33')); L = []
        for a in sys.argv[2:]: f = int(a); im = frame(f); im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); cv2.putText(im, a, (6, 18), 0, .5, (100, 230, 255), 1); L.append(im)
        n = int(os.environ.get('N', '7'));
        while len(L) % n: L.append(np.zeros_like(L[0]))
        cv2.imwrite(os.environ.get('OUT', P + 'render/still.jpg'), np.vstack([np.hstack(L[i:i + n]) for i in range(0, len(L), n)]), [1, 90])
    else:
        a, b, out = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]; p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '30', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '9', '-threads', '1', out], stdin=subprocess.PIPE)
        for f in range(a, b): p.stdin.write(frame(f).tobytes()); print(f, flush=True) if f % 20 == 0 else None
        p.stdin.close(); p.wait()
