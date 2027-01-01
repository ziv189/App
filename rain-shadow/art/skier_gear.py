# Everything the skier wears that isn't a jacket or pants: helmet, goggles, neck warmer, gloves closed round the poles, boots,
# bindings and skis. Sizes in meters, on somebody standing straight (src/view/body/skeleton.js). All of it is our own design.
import numpy as np
from scipy.interpolate import PchipInterpolator as curve
from skier_parts import Sheet, noise, scratches, step

hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
BLACK, GRAPHITE, SMOKE, STEEL, RED, CREAM, WHITE = (hexa(h) for h in ('121317', '1d1f24', '34373d', '8d9096', 'a2304a', 'b9b0a0', 'd9d7d2'))
mix = lambda a, b, k: np.asarray(a) + (np.asarray(b) - np.asarray(a)) * np.asarray(k)[..., None]
super_ = lambda a, q: np.sign(a) * np.abs(a) ** (2 / q)

def rings(centers, a, b, n, q=2., start=0.):
    """Rings of n points: middle, and the two half axes as arrows, one of each for every ring. The last point is the first again."""
    t = start + np.arange(n + 1) * 2 * np.pi / n; c, s = super_(np.cos(t), q), super_(np.sin(t), q); centers, a, b = (np.asarray(x, float) for x in (centers, a, b))
    return centers[:, None] + c[None, :, None] * a[:, None] + s[None, :, None] * b[:, None]

def out_of(p, inside):
    """Whether a sheet has to be turned round so that it looks away from `inside` (a point for each row, or one arrow it should look along)."""
    v = np.cross(p[1:, :-1] - p[:-1, :-1], p[:-1, 1:] - p[:-1, :-1]); inside = np.asarray(inside, float)
    way = (p[:-1, :-1] + p[1:, 1:]) / 2 - (inside[:-1, None] + inside[1:, None]) / 2 if inside.ndim == 2 else inside; return (v * way).sum() < 0

def block(name, z, x0, half, low, high, hold, px, paint, n=10, q=4., mirror=True):
    """A rounded box along z, closed at both ends. Lists along z, or numbers."""
    z = np.asarray(z, float); k = np.ones(len(z)); half, low, high = (np.asarray(v, float) * k for v in (half, low, high)); z = np.r_[z[0], z, z[-1]]; half, low, high = (np.r_[v[0], v, v[-1]] for v in (half, low, high)); s = np.r_[0.02, k, .02]
    c = np.stack([0 * z + x0, (low + high) / 2, z], 1); p = rings(c, np.stack([half * s, 0 * z, 0 * z], 1), np.stack([0 * z, (high - low) / 2 * s, 0 * z], 1), n, q, np.pi / n); return Sheet(name, p, hold, px, paint, mirror, flip=out_of(p, c))

def plastic(color, rough=.42, metal=0., seed=1, white=None, worn=.35):
    """Molded plastic or metal that has seen a winter: a little uneven, scratched, brighter where it rubs."""
    def paint(u, v, p):
        a = noise(u.shape, 5, seed); s = scratches(u.shape, int(u.size / 420), seed, (4, 30), 1.2) * worn; c = mix(color, np.minimum(1, np.asarray(color) * 2.2 + .05), s * .5) * (.9 + .2 * a[..., None]); w = color if white is None else white
        return dict(black=c, white=mix(w, np.asarray(w) * .8, s * .5) * (.94 + .1 * a[..., None]), rough=rough + .12 * (a - .5) + .15 * s, metal=metal, high=-s * 2e-4)
    return paint

# ------------------------------------------------------------------------------------------------------------ head

def head(b):
    hx = [('head', 1)]; H = b.at('head')[1] + b.size['crown']; out = []; mid = np.array([0, H, .008])
    def shell(t, f, more=0.):
        """A point of the helmet: `t` round it from the front, `f` down from the top."""
        d = np.stack([np.sin(f) * np.sin(t), np.cos(f), -np.sin(f) * np.cos(t)], -1); q = 2.25; deep = np.where(d[..., 2] < 0, .149, .157)
        r = (np.abs(d[..., 0] / .129) ** q + np.abs(d[..., 1] / .141) ** q + np.abs(d[..., 2] / deep) ** q) ** (-1 / q); return mid + d * (r + more)[..., None]
    n = 44; t = np.arange(n + 1) * 2 * np.pi / n; away = np.abs(np.arctan2(np.sin(t), np.cos(t)))
    low = curve([0, .7, 1.1, 1.45, 1.9, 2.5, np.pi], [.052, .05, .022, -.042, -.052, -.066, -.074])(away)   # how high the rim is, from the front round to the back
    f = np.linspace(0, 2.3, 200); rim = np.array([np.interp(-l, -(shell(np.full(200, a), f)[:, 1] - H), f) for a, l in zip(t, low)])
    k = np.linspace(0, 1, 15) ** .92; T, F = np.meshgrid(t, k); p = shell(T, np.maximum(F, 1e-3) * rim[None])
    edge = p[-1]; inward = mid + [0, -.03, 0] - edge; inward /= np.linalg.norm(inward, axis=1, keepdims=True)
    p = np.concatenate([p, [edge + [0, -.004, 0] + inward * .003, edge + [0, -.003, 0] + inward * .010, edge + [0, .012, 0] + inward * .022]])
    def paint(u, v, q):
        x, y, z = (q[..., i] for i in range(3)); hole = np.zeros(u.shape)
        for cx, z0, z1, w in ((.026, -.078, -.030, .0075), (.030, -.010, .040, .0075), (.066, -.058, -.014, .0065), (.068, .004, .044, .0065), (.030, .078, .108, .007)):
            a = np.clip((z - z0) / (z1 - z0), 0, 1); d = np.hypot(np.abs(x) - cx - .006 * a, z - (z0 + a * (z1 - z0))) * 1.0; hole = np.maximum(hole, (1 - step(d, w - .002, w + .001)) * (y > H + .03))
        line = np.exp(-((np.abs(x) - .0505 - .012 * np.cos(z * 9)) / .0012) ** 2) * (y > H + .05); lip = step(v, .80, .82); s = scratches(u.shape, 260, 3, (3, 26), 1.3) * .5; a = noise(u.shape, 6, 5)
        c = mix(mix(GRAPHITE * .42, SMOKE * .8, s * .6) * (.93 + .14 * a[..., None]), BLACK * .25, np.maximum(hole, lip * .7)); w = mix(mix(WHITE * .95, WHITE * .7, s), BLACK * .5, np.maximum(hole, lip * .9))
        return dict(black=c, white=w, rough=mix(np.zeros(1) + .36, np.zeros(1) + .9, np.maximum(hole, lip))[..., 0] + .1 * (a - .5) + .25 * s, high=-.005 * hole - .0009 * line - s * 1e-4)
    out.append(Sheet('helmet', p, hx, (420, 260), paint, flip=out_of(p, np.tile(mid, (len(p), 1)))))

    # Goggles: one big lens bent round the face, in a frame, with foam behind it.
    wide = np.radians(69); m = 24; a = wide * np.sin(np.linspace(-np.pi / 2, np.pi / 2, m + 1)) ** 1; e = np.abs(a / wide)
    round_ = np.maximum(0, 1 - np.minimum(e, 1) ** 4.5) ** (1 / 2.4); top = H + .004 + .044 * round_; bottom = H + .004 - .046 * round_ + .017 * np.exp(-(np.degrees(a) / 11) ** 2)
    def front(a, y, more=0.): return np.stack([super_(np.sin(a), 2.7) * (.112 + more), y, -.004 - np.abs(np.cos(a)) ** (2 / 2.7) * (.163 + more) - .10 * (y - H) ** 2 / .09], -1)
    k = np.linspace(0, 1, 8)[:, None]; y = top + (bottom - top) * k; p = front(np.tile(a, (8, 1)), y, .009 * (1 - (2 * k - 1) ** 2) * (1 - e ** 4))
    def lens(u, v, q):
        d = noise(u.shape, 3, 9); s = scratches(u.shape, 30, 8, (4, 24), 1.) * .4; c = mix(hexa('5d6f9c'), hexa('a8688f'), np.clip(v * 1.15 - .1 + .15 * (d - .5), 0, 1)); return dict(black=c, white=mix(c, hexa('1a1b20'), np.full(u.shape, .75)), rough=.05 + .10 * s + .05 * d * step(np.abs(u - .5), .3, .5), metal=np.full(u.shape, 1.))
    out.append(Sheet('lens', p, hx, (200, 90), lens, flip=out_of(p, (0, 0, -1))))
    loop = np.concatenate([front(a[1:-1], top[1:-1], .002), front(a[::-1], bottom[::-1], .002)[:]]); loop = np.concatenate([loop, loop[:1]]); near = np.roll(loop[:-1], -1, 0) - np.roll(loop[:-1], 1, 0); near = np.concatenate([near, near[:1]]); near /= np.linalg.norm(near, axis=1, keepdims=True)
    o = loop - [0, H, 0]; o[:, 1] = 0; o /= np.linalg.norm(o, axis=1, keepdims=True); s = np.cross(near, o); s /= np.linalg.norm(s, axis=1, keepdims=True)
    c = loop - o * .003; p = rings(c, o * .0085, s * .0065, 6, 3.); out.append(Sheet('frame', p, hx, (20, 220), plastic(BLACK, .5, seed=12, white=SMOKE), flip=out_of(p, c)))
    back = loop * [.86, 1, 1] + [0, 0, .045]; back[:, 1] = H + (loop[:, 1] - H) * .9; p = np.stack([loop - o * .006, back]); out.append(Sheet('foam', p, hx, (120, 10), lambda u, v, q: dict(black=BLACK * .6, rough=.95), flip=out_of(p, np.array([[0, H, -.1], [0, H, -.06]]))))
    a = np.linspace(wide * .97, 2 * np.pi - wide * .97, 29); y = np.interp(np.abs(a - np.pi), [0, 1.2, 2.0], [H - .006, H + .004, H + .003]); half = np.interp(np.abs(a - np.pi), [0, 1.7, 2.0], [.019, .020, .015]); rows = []
    for g in (-1, -.94, 0, .94, 1):
        yy = y - g * half; ff = np.array([np.interp(-(v - H), -(shell(np.full(200, q), f)[:, 1] - H), f) for q, v in zip(a, yy)]); rows.append(shell(a, ff, np.full(len(a), .0012 if abs(g) == 1 else .0045)))
    p = np.array(rows); near_ = np.interp(np.abs(a - np.pi), [1.72, 1.98], [0, 1])[None, :, None]; p = p * (1 - near_) + near_ * np.stack([front(a, y - g * half, -.002) for g in (-1, -.94, 0, .94, 1)])
    def band(u, v, q):
        rib = np.sin(v * np.pi * 2 * 9) * .5 + .5; clip = ((np.abs(u - .5) < .035) & (np.abs(v - .5) < .46)) * 1.; stripe = ((np.abs(v - .5) < .16) & (np.abs(u - .5) > .06)) * 1.
        return dict(black=mix(mix(GRAPHITE * .5, CREAM * .3, stripe * .6), BLACK * .6, clip) * (.85 + .2 * rib[..., None]), rough=.85 - .4 * clip, high=rib * 2e-4 + clip * .002)
    out.append(Sheet('strap', p, hx, (300, 24), band, flip=out_of(p, np.tile(mid, (5, 1)))))

    # The neck warmer, pulled up over the nose and bunched at the neck. Breath has frozen on it.
    r = [(-.006, .086, .118, .092, 1, 0, 0), (-.030, .089, .128, .096, 1, 0, 0), (-.055, .089, .127, .098, 1, 0, 0), (-.078, .085, .121, .098, 1, 0, 0), (-.098, .080, .110, .095, .9, .1, 0), (-.116, .077, .097, .092, .75, .25, 0), (-.132, .080, .092, .094, .55, .45, 0), (-.147, .074, .080, .088, .35, .65, 0), (-.162, .080, .084, .093, .15, .8, .05), (-.178, .074, .074, .086, 0, .85, .15), (-.195, .080, .080, .09, 0, .65, .35), (-.225, .078, .076, .086, 0, .4, .6)]
    r = np.array(r); n = 26; t = -np.arange(n + 1) * 2 * np.pi / n; c, s = np.cos(t), np.sin(t); wob = lambda i: 1 + .022 * np.sin(3 * t + i * 1.9) + .016 * np.sin(5 * t - i * 2.7)
    p = np.stack([np.stack([s * w * wob(i), np.full(n + 1, H + y) + .006 * np.sin(2 * t + i), -c * np.where(c > 0, fr, bk) * wob(i) + .004], -1) for i, (y, w, fr, bk, *_) in enumerate(r)])
    def knit(u, v, q):
        rib = np.abs(np.sin(u * np.pi * 110)); a = noise(u.shape, 7, 21); cold = np.exp(-((u - .5) * 0 + np.minimum(u, 1 - u)) ** 2 / .0045) * np.exp(-((v - .22) / .16) ** 2); ice = np.clip(cold * 1.5 * (.35 + a) - .25, 0, 1) * step(noise(u.shape, 40, 22, 2), .25, .7)
        return dict(black=mix(mix(BLACK, GRAPHITE, a), WHITE, ice * .8), white=mix(mix(BLACK, GRAPHITE, a), WHITE, ice * .8), rough=.92 - .2 * ice, high=rib * 4e-4 + ice * 8e-4 + .0016 * noise(u.shape, 5, 23, stretch=(1, 3)))
    hold = [('head', r[:, 4:5]), ('neck', r[:, 5:6]), ('chest', r[:, 6:7])]; out.append(Sheet('warmer', p, hold, (300, 130), knit, flip=out_of(p, np.stack([0 * r[:, 0], H + r[:, 0], 0 * r[:, 0]], 1)))); return out

# ----------------------------------------------------------------------------------------------------------- hands

def hands(b):
    """The right one. The pole goes through the fist from the front, where the thumb is, to the back."""
    wrist = b.at('handR'); x0, y0 = wrist[0], wrist[1] - b.size['palm']; fist = [('fistR', 1)]; out = []
    def leather(u, v, q):
        a = noise(u.shape, 9, 31); g = noise(u.shape, 60, 32, 2); return dict(black=mix(BLACK * .9, SMOKE * .8, a * .5) * (.85 + .25 * g[..., None]), white=mix(BLACK * .9, SMOKE * .8, a * .5) * (.85 + .25 * g[..., None]), rough=.62 + .2 * (g - .5), high=g * 3e-4)
    def back(u, v, q):
        d = leather(u, v, q); seam = np.exp(-((np.abs(np.sin(u * np.pi * 4)) * 1.0) / .05) ** 2) * (v > .45); strap = ((v > .24) & (v < .37)) * 1.; pad = step(v, .5, .6) * (1 - step(v, .8, .9)) * (np.abs(np.sin(u * np.pi * 4)) ** .5); d['high'] = d['high'] + .0025 * pad - .001 * seam + strap * .0022
        d['black'] = mix(d['black'], SMOKE, strap * .7); d['white'] = d['black']; return d
    k = [(.975, 0, .041, .046), (.950, 0, .039, .044), (.928, 0, .035, .040), (.912, .001, .034, .041), (.895, .005, .032, .0455), (.876, .011, .0285, .049), (.860, .017, .024, .0495), (.848, .022, .018, .048), (.842, .024, .004, .044)]
    k = np.array(k); c = np.stack([x0 + k[:, 1], k[:, 0], 0 * k[:, 0]], 1); p = rings(c, np.stack([k[:, 2], 0 * k[:, 0], 0 * k[:, 0]], 1), np.stack([0 * k[:, 0], 0 * k[:, 0], k[:, 3]], 1), 16, 2.3); s = np.array([1, .9, .6, .25, 0, 0, 0, 0, 0])[:, None]
    out.append(Sheet('palm', p, [('fistR', 1 - s), ('handR', s)], (190, 120), back, True, flip=out_of(p, c)))
    def finger(name, line, r, n=8):
        line = np.array(line, float); r = np.array(r, float); d = np.gradient(line, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); a = np.cross(d, [0, 0, 1.]); a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9; e = np.cross(d, a)
        q = rings(line, a * r[:, None], e * r[:, None], n); return Sheet(name, q, fist, (60, 100), leather, True, smooth=name + str(round(float(line[0, 2]), 3)), flip=out_of(q, line))
    for z, big in ((-.035, 1.), (-.0118, 1.05), (.0115, 1.), (.0335, .88)):
        a = np.radians([38, 12, -18, -50, -84, -118, -150, -178, -198, -206]); far = np.array([.027, .0295, .0305, .031, .0305, .030, .0295, .029, .028, .0275]) * (.9 + .1 * big); r = np.array([.0120, .0130, .0132, .0125, .0130, .0124, .0120, .0116, .0090, .0015]) * big
        out.append(finger('finger', np.stack([x0 + far * np.cos(a), y0 - .004 + far * np.sin(a), np.full(len(a), z) * (1 + .05 * np.sin(a))], 1), r))
    out.append(finger('finger', [(x0 + .006, y0 + .050, -.028), (x0 - .004, y0 + .040, -.040), (x0 - .014, y0 + .028, -.048), (x0 - .023, y0 + .013, -.049), (x0 - .030, y0 - .002, -.044), (x0 - .034, y0 - .013, -.036), (x0 - .0355, y0 - .021, -.029), (x0 - .0355, y0 - .024, -.026)], [.013, .0155, .0155, .0145, .0145, .0130, .0095, .0015]))
    return out

def pole(b):
    x0, y0, z0 = b.at('poleR'); h = [('poleR', 1)]; out = []; n = 10
    def bar(name, rows, px, paint, n=n, q=2.):
        k = np.array(rows, float); c = np.stack([0 * k[:, 0] + x0, y0 - k[:, 0], 0 * k[:, 0] + z0], 1); o = 0 * k[:, 0]; p = rings(c, np.stack([k[:, 1], o, o], 1), np.stack([o, o, k[:, 1]], 1), n, q); out.append(Sheet(name, p, h, px, paint, True, flip=out_of(p, c)))
    bar('grip', [(-.088, .002), (-.086, .012), (-.078, .0175), (-.066, .0175), (-.055, .0150), (-.03, .0155), (-.01, .0150), (.012, .0155), (.034, .0150), (.052, .0158), (.062, .0185), (.068, .0150), (.072, .009)], (48, 72), lambda u, v, q: dict(black=mix(BLACK, GRAPHITE, noise(u.shape, 6, 41)), rough=.8, high=6e-4 * np.sin(v * np.pi * 44)))
    def tube(u, v, q):
        s = scratches(u.shape[::-1], 60, 42, (6, 30), .6).T * .7; band = ((v > .055) & (v < .10)) * 1. + ((v > .115) & (v < .125)) * 1.; c = mix(mix(GRAPHITE * 1.1, STEEL, s * .6), CREAM, band * .55); w = mix(mix(WHITE, STEEL, s * .5), GRAPHITE, band * .8); return dict(black=c, white=w, rough=.36 + .2 * s, metal=.55 - .5 * band)
    bar('shaft', [(.066, .0085), (.3, .0084), (.6, .0076), (.85, .0068), (1.0, .0062), (1.055, .0058)], (16, 300), tube, 8); bar('spike', [(1.052, .0068), (1.072, .0062), (1.090, .0035), (1.10, .001)], (16, 16), plastic(STEEL, .35, 1., 43), 6)
    # The basket is a little star, so it floats and still lets powder through.
    t = np.arange(33) * 2 * np.pi / 32; lobe = .024 + .014 * step(np.cos(t * 8), -.5, .55); c = np.array([(0, .007), (.002, .012), (.006, 1.), (.0095, 1.), (.012, .010), (.016, .007)]); p = np.stack([np.stack([x0 + np.cos(t) * (lobe if r == 1 else r), np.full(33, y0 - 1.008 - d), z0 + np.sin(t) * (lobe if r == 1 else r)], -1) for d, r in c])
    out.append(Sheet('basket', p, h, (80, 24), plastic(BLACK, .55, seed=44, white=SMOKE), True, flip=out_of(p, np.stack([np.full(6, x0), y0 - 1.016 + 0 * c[:, 0], np.full(6, z0)], 1))))
    a = np.linspace(0, 2 * np.pi, 19); mid = np.stack([x0 + .046 * np.sin(a), y0 + .030 + .046 * np.cos(a), z0 + .004 + .036 * (1 - np.cos(a))], 1); w = np.stack([0 * a, .004 + 0 * a, .008 + 0 * a], 1)
    for s in (1, -1): off = np.stack([np.sin(a), np.cos(a), 0 * a], 1) * .0007 * s; p = np.stack([mid + w + off, mid - w + off]); out.append(Sheet('loop', p, h, (80, 8), lambda u, v, q: dict(black=mix(BLACK, SMOKE, .5 + .5 * np.sin(u * 400)), rough=.9), True, smooth=f'loop{s}', flip=s < 0))
    return out

# ------------------------------------------------------------------------------------------------------- boots and skis

def boots(b):
    x0 = b.at('bootR')[0]; foot, ski = [('bootR', 1)], [('skiR', 1)]; out = []
    rows = np.array([(-.215, .010, .046, .062), (-.212, .030, .040, .074), (-.198, .0435, .037, .087), (-.172, .0495, .036, .098), (-.140, .0515, .036, .107), (-.108, .0515, .036, .118), (-.078, .0505, .036, .135), (-.050, .0495, .036, .158), (-.022, .048, .036, .180), (.014, .0455, .036, .196), (.052, .0435, .036, .196), (.082, .0425, .036, .178), (.100, .037, .038, .140), (.107, .026, .044, .104), (.108, .006, .060, .080)])
    z, half, low, high = rows.T; c = np.stack([0 * z + x0, (low + high) / 2, z], 1); p = rings(c, np.stack([half, 0 * z, 0 * z], 1), np.stack([0 * z, (high - low) / 2, 0 * z], 1), 16, 2.7)
    def shell(u, v, q):
        d = plastic(GRAPHITE * .9, .38, seed=51, worn=.6)(u, v, q); x, y, z = (q[..., i] for i in range(3)); flap = np.exp(-((x - x0 - .012 - .1 * (z + .1)) / .0022) ** 2) * (y > .09) * (z < .0); groove = np.exp(-((y - .068 - .05 * np.maximum(0, z + .02)) / .0016) ** 2); wet = step(noise(u.shape, 12, 52), .62, .8) * (y < .1)
        d['high'] = d['high'] - .0022 * np.maximum(flap, groove); d['black'] = mix(d['black'], BLACK * .4, np.maximum(flap, groove) * .8); d['white'] = d['black']; d['rough'] = d['rough'] - .12 * wet; return d
    out.append(Sheet('shell', p, foot, (150, 230), shell, True, flip=out_of(p, c)))
    for name, zs, hw, lo, hi in (('lug', [-.224, -.172], .0345, .0335, .060), ('lug', [.066, .118], .0345, .0335, .064)): out.append(block(name, zs, x0, hw, lo, hi, foot, (40, 24), plastic(BLACK, .6, seed=53)))
    y = np.array([.130, .150, .190, .240, .300, .350, .395, .415]); w = np.array([.050, .054, .056, .057, .060, .063, .065, .062]); f = np.array([.064, .070, .070, .066, .066, .069, .071, .068]); r = np.array([.066, .070, .072, .071, .071, .072, .073, .070]); n = 16; t = -np.arange(n + 1) * 2 * np.pi / n
    p = np.stack([np.stack([x0 + np.sin(t) * w[i], np.full(n + 1, y[i]), .004 - np.cos(t) * np.where(np.cos(t) > 0, f[i], r[i])], -1) for i in range(8)])[::-1]; s = np.interp(y, [.13, .22], [.35, 1])[::-1, None]
    out.append(Sheet('cuff', p, [('shinR', s), ('bootR', 1 - s)], (150, 120), plastic(GRAPHITE, .42, seed=54, worn=.5), True, flip=out_of(p, np.stack([0 * y + x0, y[::-1], 0 * y], 1))))
    # Two buckles over the foot: a wire across it and a lever on the outside.
    top = lambda zz: np.interp(zz, z, high); side = lambda zz: np.interp(zz, z, half)
    for zz in (-.135, -.082):
        a = np.linspace(-.85, 1.25, 9); xx, yy = side(zz), (top(zz) - .036) / 2; line = np.stack([x0 + super_(np.sin(a), 2.7) * (xx + .003), .036 + yy + super_(np.cos(a), 2.7) * (yy + .004), zz - .012 * np.sin(a)], 1); g = np.array([0, 0, .0075]); up = np.stack([super_(np.sin(a), 2.) * .004, super_(np.cos(a), 2.) * .004, 0 * a], 1)
        p = np.stack([line - g, line - g * .9 + up, line + g * .9 + up, line + g]); out.append(Sheet('wire', p, foot, (80, 16), plastic(STEEL * .8, .32, .9, 55, worn=.8), True, smooth=f'wire{zz}', flip=out_of(p, (.5, 1, 0))))
        out.append(block('lever', [zz - .020, zz - .012, zz + .014, zz + .020], x0 + side(zz) + .004, [.004, .006, .006, .003], [.058, .054, .056, .060], [.092, .100, .098, .088], foot, (32, 24), plastic(SMOKE, .35, .6, 56, worn=.8), 8))
    # Bindings: the toe piece with its two wings, the plate under the sole, the heel piece with its lever, the brake.
    dark, bright = plastic(BLACK, .45, seed=57, white=SMOKE), plastic(STEEL * .7, .35, .8, 58, worn=.8)
    out += [block('toe', [-.300, -.290, -.262, -.236, -.222], x0, [.018, .026, .030, .030, .024], .024, [.040, .054, .064, .066, .058], ski, (48, 40), dark), block('plate', [-.205, -.120], x0, .041, .022, .0335, ski, (32, 24), bright), block('heelplate', [.055, .120], x0, .039, .022, .033, ski, (32, 20), bright), block('heel', [.112, .122, .150, .180, .204], x0, [.022, .027, .030, .028, .016], .024, [.066, .080, .076, .060, .040], ski, (48, 40), dark), block('catch', [.136, .150, .196, .212], x0, [.010, .014, .013, .009], [.074, .078, .084, .090], [.080, .088, .094, .096], ski, (24, 24), plastic(RED * .8, .4, seed=59, white=SMOKE), 8)]
    for s in (-1, 1): out.append(block('wing', [-.236, -.226, -.196, -.186], x0 + s * .033, [.006, .009, .007, .004], .040, [.060, .068, .066, .058], ski, (20, 16), dark, 8)); out.append(block('brake', [.02, .03, .11, .195, .205], x0 + s * .0575, .0032, [.030, .028, .022, .004, .002], [.037, .035, .029, .011, .008], ski, (16, 20), plastic(STEEL * .5, .4, .8, 60), 6))
    return out

def skis(b):
    """1.8 m long, 98 mm wide under the boot, turned up at both ends."""
    x0 = b.at('skiR')[0]; S = np.array([(-.94, .012, .112, .006), (-.934, .030, .105, .006), (-.918, .045, .092, .007), (-.890, .055, .072, .0085), (-.850, .0605, .049, .009), (-.800, .0628, .027, .010), (-.74, .0625, .011, .012), (-.66, .0595, .0025, .014), (-.54, .0553, 0, .0165), (-.40, .052, 0, .019), (-.25, .0497, 0, .0215), (-.05, .0487, 0, .0235), (.12, .0492, 0, .0225), (.28, .0505, 0, .0205), (.44, .0537, 0, .0175), (.58, .0572, .0015, .0145), (.67, .0592, .009, .012), (.74, .0588, .022, .0105), (.79, .0555, .038, .0095), (.825, .047, .053, .0085), (.848, .034, .064, .0075), (.858, .018, .070, .0065), (.86, .008, .071, .006)])
    z, half, low, thick = S.T; k = np.clip((np.abs(z) - .2) / .62, 0, 1)[:, None]; hold = [('tipR', k * (z < 0)[:, None]), ('tailR', k * (z >= 0)[:, None]), ('skiR', 1 - k)]; out = []
    def hills(u, v):
        """Lines of equal height, like on a map of a mountain nobody has named."""
        h = noise(u.shape, 2.2, 71, 3, (1, 7)); g = h * 15; d = np.abs(g - np.round(g)); return 1 - step(d, .035, .11), np.round(g)
    def top(u, v, q):
        line, n = hills(u, v); a = noise(u.shape, 6, 72, stretch=(1, 8)); s = scratches(u.shape[::-1], 420, 73, (6, 70), .5).T; edge = 1 - step(np.minimum(u, 1 - u), .02, .06); tail = step(v, .795, .80) * (1 - step(v, .93, .935)); stripe = np.exp(-((v - .765) / .004) ** 2) + np.exp(-((v - .782) / .002) ** 2); worn = np.clip(s * .7 + edge * (.3 + .7 * a) * .6, 0, 1)
        c = mix(mix(BLACK * 1.15, CREAM * .62, line * (.35 + .5 * a) * (1 - tail)), RED * .85, tail); c = mix(c, CREAM * .8, np.clip(stripe, 0, 1)); c = mix(c, STEEL * .8, worn * .55); w = mix(mix(WHITE * 1.02, SMOKE * 1.6, line * .6 * (1 - tail)), SMOKE, tail * .8); w = mix(w, STEEL, worn * .4)
        return dict(black=c, white=w, rough=.34 + .18 * a + .2 * worn, high=-s * 2.5e-4)
    def base(u, v, q):
        s = scratches(u.shape[::-1], 900, 74, (30, 260), .02).T; deep = scratches(u.shape[::-1], 26, 75, (20, 160), .12, 2).T; edge = 1 - step(np.minimum(u, 1 - u), .022, .034); a = noise(u.shape, 5, 76, stretch=(1, 10)); band = step(v, .30, .302) * (1 - step(v, .62, .622))
        c = mix(mix(RED, BLACK * 1.2, band), CREAM * .8, np.clip(s * .22 + deep * .5, 0, 1)) * (.85 + .25 * a[..., None]); c = mix(c, STEEL * 1.1, edge); w = mix(mix(WHITE * .85, SMOKE, band), STEEL, np.clip(s * .25 + deep * .5, 0, 1)); w = mix(w, STEEL * 1.1, edge)
        return dict(black=c, white=w, rough=mix(np.zeros(1) + .42, np.zeros(1) + .22, edge)[..., 0] + .15 * a + .1 * s, metal=edge, high=-s * 1.5e-4 - deep * 4e-4)
    col = np.array([-1, -.94, -.5, 0, .5, .94, 1]); dome = np.array([-.0022, -.0005, .0006, .001, .0006, -.0005, -.0022]); p = np.stack([np.stack([x0 + col * h, l + t + dome * min(1, h / .04), np.full(7, zz)], -1) for zz, h, l, t in S]); out.append(Sheet('top', p, hold, (104, 1016), top, True, flip=out_of(p, (0, 1, 0))))
    p = np.stack([np.stack([x0 + np.array([-1, 0, 1]) * h, np.full(3, l), np.full(3, zz)], -1) for zz, h, l, t in S]); out.append(Sheet('base', p, hold, (80, 1016), base, True, flip=out_of(p, (0, -1, 0))))
    def wall(u, v, q): a = noise(u.shape, 3, 77, stretch=(1, 30)); e = step(u, .72, .78); return dict(black=mix(BLACK * 1.3, STEEL, e) * (.8 + .3 * a[..., None]), white=mix(WHITE * .8, STEEL, e) * (.8 + .3 * a[..., None]), rough=.5 - .25 * e, metal=e)
    for s in (-1, 1): p = np.stack([np.stack([x0 + s * np.array([h, h]), np.array([l + t - .0022 * min(1, h / .04), l]), np.array([zz, zz])], -1) for zz, h, l, t in S]); out.append(Sheet('wall', p, hold, (14, 500), wall, True, smooth=f'wall{s}', flip=out_of(p, (s, 0, 0))))
    return out

def gear(b): return head(b) + hands(b) + pole(b) + boots(b) + skis(b)
