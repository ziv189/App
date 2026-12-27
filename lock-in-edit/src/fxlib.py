"""Image toolbox for the comp. Work happens in linear light; type is laid in after the grade."""
import cv2, numpy as np, os, json, functools
from PIL import Image, ImageDraw, ImageFont
cv2.setNumThreads(int(os.environ.get('CVT', '1')))
P = '/tmp/claude-0/s/186910648072/scratchpad/'; A = P + 'assets/'; FT = A + 'fonts/'; W, H = 1080, 1920
LUT = (np.arange(256) / 255.) ** 2.2
LUT = LUT.astype(np.float32)
def lin(u8): return LUT[u8[..., ::-1]]                       # BGR8 -> linear RGB
def tone(x): x = np.maximum(x, 0); return np.clip(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0, 1) ** (1 / 2.2)
def itone(y): """display value -> linear that tone() maps back to it"""; y = np.clip(y, 0, .995) ** 2.2; a, b, c = y * 2.43 - 2.51, y * .59 - .03, y * .14; return (-b - np.sqrt(np.maximum(b * b - 4 * a * c, 0))) / (2 * a)
def lum(x): return x[..., 0] * .2627 + x[..., 1] * .678 + x[..., 2] * .0593
def ss(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def eo(x, p=3): return 1 - (1 - np.clip(x, 0, 1)) ** p
def ei(x, p=3): return np.clip(x, 0, 1) ** p
def eback(x, s=1.7): x = np.clip(x, 0, 1) - 1; return 1 + (s + 1) * x ** 3 + s * x ** 2
# ---- grades (linear in, linear out)
def g_bw(x, k=1.12, warm=.035, g=1.18): l = lum(x) ** g * k; return np.stack([l * (1 + warm), l, l * (1 - warm * 1.3)], -1)
def g_cold(x, mix=.25, g=1.15): l = lum(x) ** g * 1.15; t = np.stack([l * .50, l * .80, l * 1.22], -1); return t * (1 - mix) + x * mix
_ex = np.float32([0, .04, .16, .38, .75, 1.6, 4]); _er = np.float32([0, .035, .23, .80, 1.7, 3.0, 5.]); _eg = np.float32([0, .006, .035, .20, .72, 2.0, 4.6]); _eb = np.float32([0, .003, .008, .030, .16, 1.0, 3.8])
_LI = np.linspace(0, 4, 4096, dtype=np.float32); _EL = np.stack([np.interp(_LI, _ex, c) for c in (_er, _eg, _eb)], -1).astype(np.float32)
def g_ember(x, mix=.0, k=1.): l = np.clip(lum(x) * k, 0, 3.999); e = _EL[(l * (4095 / 4.)).astype(np.int32)]; return e * (1 - mix) + x * mix if mix else e
def g_warm(x): l = lum(x)[..., None]; return (l * .25 + x * .75) * np.float32([1.14, 1.0, .80]) * 1.06 + .004
def g_iris(x): l = lum(x)[..., None]; s = np.clip((x.max(-1, keepdims=True) - x.min(-1, keepdims=True)) / (x.max(-1, keepdims=True) + 1e-4), 0, 1); return g_bw(x) * (1 - .0 * s)
# ---- geometry
def warpM(x, M, border=cv2.BORDER_CONSTANT, size=(W, H), interp=cv2.INTER_LINEAR): return cv2.warpAffine(x, np.float32(M), size, flags=interp, borderMode=border)
def zoomrot(x, s=1., rot=0., dx=0., dy=0., cx=W / 2, cy=H / 2, border=cv2.BORDER_REFLECT_101):
    if abs(s - 1) < 1e-4 and abs(rot) < 1e-5 and abs(dx) + abs(dy) < .02: return x
    c, d = np.cos(rot) * s, np.sin(rot) * s; return warpM(x, [[c, -d, cx + dx - c * cx + d * cy], [d, c, cy + dy - d * cx - c * cy]], border)
def aberr(x, k, cx=W / 2, cy=900):
    if k < 2e-4: return x
    o = x.copy(); o[..., 0] = zoomrot(x[..., 0], 1 + k, cx=cx, cy=cy); o[..., 2] = zoomrot(x[..., 2], 1 - k, cx=cx, cy=cy); return o
def small(x, k): return cv2.resize(x, (x.shape[1] // k, x.shape[0] // k), interpolation=cv2.INTER_AREA)
def big(x): return cv2.resize(x, (W, H), interpolation=cv2.INTER_LINEAR)
def bloom(x, amt=.12, thr=.55, tint=(1., .82, .62), wide=1.):
    s = small(x, 4); l = lum(s)[..., None]; s = s * np.clip((l - thr) / (l + .25), 0, 1); a = cv2.GaussianBlur(s, (0, 0), 3.2); t = small(s, 4); b = cv2.GaussianBlur(t, (0, 0), 3.2 * wide); c = cv2.GaussianBlur(t, (0, 0), 11. * wide); hs, ws = s.shape[:2]
    return x + big(a * .55 + cv2.resize(b, (ws, hs)) * .8 * np.float32(tint) + cv2.resize(c, (ws, hs)) * .9 * np.float32(tint) ** 1.6) * amt
def rays(x, cx, cy, amt, thr=1.0, L=.55, n=6, tint=(1., .62, .30)):
    s = small(x, 4); l = lum(s)[..., None]; s = np.minimum(s * (l > thr), 6.); o = s; c = (cx / 4, cy / 4)
    for i in range(n): z = 1 + L * 2. ** (-i); o = .5 * (o + zoomrot(o, z, cx=c[0], cy=c[1], border=cv2.BORDER_CONSTANT)[:, :] if False else o + warpM(o, [[z, 0, c[0] * (1 - z)], [0, z, c[1] * (1 - z)]], size=(W // 4, H // 4))) 
    return x + big(cv2.GaussianBlur(o, (0, 0), 1.2)) * amt * np.float32(tint)
_yy, _xx = np.mgrid[0:H, 0:W].astype(np.float32)
RAD = np.hypot(_xx - 540, _yy - 900)
def vignette(k=.55, cy=930, r0=.45): d = np.hypot((_xx - 540) / 900, (_yy - cy) / 1250); return (1 - k * ss((d - r0) / .75))[..., None].astype(np.float32)
VIG = {k: vignette(k) for k in (.35, .6, .85)}
_gr = np.random.default_rng(1); GRAIN = [cv2.GaussianBlur(_gr.standard_normal((H + 128, W + 128)).astype(np.float32), (0, 0), .62) * 1.55 + cv2.GaussianBlur(_gr.standard_normal((H + 128, W + 128)).astype(np.float32), (0, 0), 1.5) * 1.6 for _ in range(4)]
def grain(y, f, amt=.022):
    r = np.random.default_rng(f * 7919 + 3); g = GRAIN[r.integers(0, 4)]; a, b = r.integers(0, 128, 2); g = g[a:a + H, b:b + W]; g = g[:, ::-1] if r.random() < .5 else g; l = lum(y); return y + (g * amt * (.45 + 1.1 * np.sqrt(np.clip(l, 0, 1)) * (1.15 - np.clip(l, 0, 1))))[..., None]
def ringmask(R, w, cx=540., cy=900., soft=1.2): r = RAD if (cx, cy) == (540., 900.) else np.hypot(_xx - cx, _yy - cy); return np.clip((w / 2 + soft / 2 - np.abs(r - R)) / soft, 0, 1)
def disc(R, cx=540., cy=900., soft=1.5): r = RAD if (cx, cy) == (540., 900.) else np.hypot(_xx - cx, _yy - cy); return np.clip((R - r) / soft + .5, 0, 1)
# ---- type
@functools.lru_cache(64)
def font(n, s): return ImageFont.truetype(FT + n, s)
SERIF, ITAL, ANTON, EXP, EXPM = 'X_Instrument_Serif.ttf', 'X_Instrument_Serif_Italic.ttf', 'Anton.ttf', 'X_Archivo_wdth_wght_125_900.ttf', 'X_Archivo_wdth_wght_125_600.ttf'
@functools.lru_cache(400)
def glyphs(t, fn, size, track=0, stroke=0):
    """alpha mask of a string, plus (ascent offset)"""
    f = font(fn, size); 
    if track: w = sum(f.getlength(c) + track for c in t) - track
    else: w = f.getlength(t)
    a, d = f.getmetrics(); pad = 40; im = Image.new('L', (int(w) + 2 * pad, a + d + 2 * pad), 0); D = ImageDraw.Draw(im); x = pad
    if track:
        for c in t: D.text((x, pad), c, font=f, fill=255); x += f.getlength(c) + track
    elif stroke: D.text((pad, pad), t, font=f, fill=0, stroke_width=stroke, stroke_fill=255); D.text((pad, pad), t, font=f, fill=0)
    else: D.text((pad, pad), t, font=f, fill=255)
    return np.asarray(im, np.float32) / 255, w, a, pad
def put(dst, m, x, y, a=1.):
    """max-composite mask m into 2D dst at float x,y (subpixel)"""
    h, w = m.shape; ix, iy = int(np.floor(x)), int(np.floor(y)); fx, fy = x - ix, y - iy
    if fx > .01 or fy > .01: m = cv2.warpAffine(m, np.float32([[1, 0, fx], [0, 1, fy]]), (w + 1, h + 1)); h, w = m.shape
    x0, y0, x1, y1 = max(ix, 0), max(iy, 0), min(ix + w, dst.shape[1]), min(iy + h, dst.shape[0])
    if x1 > x0 and y1 > y0: s = m[y0 - iy:y1 - iy, x0 - ix:x1 - ix] * a; d = dst[y0:y1, x0:x1]; np.maximum(d, s, out=d)
