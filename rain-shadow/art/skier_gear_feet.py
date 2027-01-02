# Boots of glossy blue plastic on white soles, the bindings, and two different skis, as on the owner's sheet.
import numpy as np
from scipy.interpolate import PchipInterpolator as curve
from skier_gear_kit import SATIN, SHAPES, Drawing, Plate, Sheet, bell, hexa, mix, noise, outward, power, soft, step, traced, unit

WHITE, BLACK, GRAPHITE, NAVY, STEEL, SILVER, GLOSS, SKI = (hexa(h) for h in ('f4f3f7', '0b0c10', '272c39', '0b1b5c', '6f737c', 'e6e5e7', '0a29ae', '03218f'))
plain = lambda color, rough=.4, metal=0.: lambda u, v, q: dict(color=np.broadcast_to(color, u.shape + (3,)) * (.94 + .1 * noise(u.shape, 4, 9))[..., None], rough=rough, metal=metal)

def ring(c, half, tall, n, q, flat=None):
    """Rings across a boot: middle, half as wide and half as high. The first point is above."""
    t = np.arange(n + 1) * 2 * np.pi / n; s, k = power(np.sin(t), q), power(np.cos(t), q); return np.stack([c[:, :1] + s[None] * half[:, None], c[:, 1:2] + k[None] * tall[:, None], np.broadcast_to(c[:, 2:3], (len(c), n + 1))], -1)

def boots(b):
    x0 = b.at('bootR')[0]; foot = [('bootR', 1)]; out = []
    # The shell from the toe to the heel: z, half as wide, its lower and its upper edge.
    k = np.array([(-.2062, .0005, .076, .077), (-.2060, .016, .069, .083), (-.2045, .034, .063, .0925), (-.1995, .0465, .0590, .1005), (-.1900, .0545, .0575, .1068), (-.1740, .0595, .0570, .1125), (-.1510, .0612, .0570, .1175), (-.1260, .0606, .0570, .1240), (-.1000, .0588, .0570, .1345), (-.0760, .0562, .0570, .1490), (-.0500, .0530, .0570, .1670), (-.0220, .0500, .0570, .1840), (.0100, .0475, .0570, .1980),
                  (.0420, .0455, .0570, .1980), (.0680, .0435, .0570, .1780), (.0820, .0380, .0585, .1420), (.0880, .0280, .0630, .1100), (.0890, .0080, .0740, .0860), (.0890, .0005, .0790, .0810)])
    z, half, low, high = k.T; c = np.stack([0 * z + x0, (low + high) / 2, z], 1); p = ring(c, half, (high - low) / 2, 18, 2.75)
    def shell(u, v, q):
        x, y, z = np.abs(q[..., 0] - x0), q[..., 1], q[..., 2]; a = noise(u.shape, 4, 51); top = np.interp(z, k[:, 0], high); toe = bell(z + .1480 + 1.1 * (x - .02).clip(0), .0010) * (y > .068); seam = bell(y - .0665, .0009); flap = bell(x - .024 - .05 * (z + .15).clip(0), .0010) * (z > -.150) * (y > .08); rivet = np.max([1 - step(np.hypot((z - zz) * .8, (x - xx)), .0030, .0038) for zz, xx in ((-.1330, .047), (-.1130, .050))], 0) * (y > .085)
        line = np.maximum(np.maximum(toe, .6 * seam), flap) * step(v, .07, .11); c = mix(GLOSS * (.96 + .08 * a)[..., None], BLACK, .75 * line); c = mix(c, hexa('4a66e6'), .34 * bell(top - y - .0120, .0060) * step(-z, .120, .170) * (1 - step(x, .030, .056))); c = mix(c, np.array([.86, .86, .87]), rivet); return dict(color=c, rough=.11 + .25 * line, high=-.0012 * line + .0008 * rivet, metal=.0)
    out.append(Sheet('shell', p, foot, (320, 460), shell, True, inside=c))
    # The sole: white round the toe, black with treads behind it.
    k2 = np.array([(-.2115, .030), (-.2095, .0460), (-.2020, .0560), (-.1880, .0605), (-.1650, .0622), (-.1300, .0620), (-.0900, .0590), (-.0500, .0545), (.0, .0500), (.0500, .0475), (.0800, .0440), (.0920, .0340), (.0940, .0200)]); right = np.column_stack([k2[:, 1], k2[:, 0]]); loop = np.vstack([right, (right * [-1, 1])[::-1]]); n = len(loop); loop = np.vstack([loop, loop[:1]]); m = np.array([0, -.06])
    rows = [(.9, .0335), (1., .0352), (1.0, .0440), (1.0, .0570), (.985, .0610), (.90, .0618)]; p = np.array([np.stack([x0 + loop[:, 0] * s, np.full(n + 1, y) + (.0030 * step(-loop[:, 1], .165, .2) if y < .036 else 0), m[1] + (loop[:, 1] - m[1]) * (1 - (1 - s) * .5)], 1) for s, y in rows])
    def sole(u, v, q):
        x, y, z = q[..., 0] - x0, q[..., 1], q[..., 2]; front = 1 - step(z - .9 * (.060 - y), -.1560, -.1535); low_ = .0405 + .0050 * np.maximum(0, 1 - (x / .046) ** 2); rim = step(y, low_ - .0006, low_ + .0006) * (1 - step(y, .0590, .0600)); tread = step(.5 - np.abs(((z + .5) / .0240) % 1 - .5), .30, .36) * (1 - step(y, .0395, .0410)) * (z > -.15); white = front * rim * (1 - bell(np.abs(x) - .0505, .0011) * (z < -.19))
        return dict(color=mix(mix(BLACK * 1.5, WHITE, white), BLACK * .5, tread), rough=.55 - .25 * white, high=.0010 * white - .0018 * tread)
    out.append(Sheet('sole', p, foot, (900, 90), sole, True, inside=np.array([x0, .045, -.06]), edge=50))
    out.append(Plate('under', loop[:-1][::3] * [.9, .97], .0340, .0345, foot, (-.065, -.215, .065, .1), (20, 40), plain(BLACK), .0004, True, x0=x0))
    y = np.array([.130, .150, .190, .240, .300, .350, .395, .415]); w = np.array([.050, .054, .056, .057, .060, .063, .065, .062]); f = np.array([.064, .070, .070, .066, .066, .069, .071, .068]); r = np.array([.066, .070, .072, .071, .071, .072, .073, .070]); n = 14; t = -np.arange(n + 1) * 2 * np.pi / n
    p = np.stack([np.stack([x0 + np.sin(t) * w[i], np.full(n + 1, y[i]), .004 - np.cos(t) * np.where(np.cos(t) > 0, f[i], r[i])], -1) for i in range(8)])[::-1]; s = np.interp(y, [.13, .22], [.35, 1])[::-1, None]
    def cuff(u, v, q): a = noise(u.shape, 4, 54); rim = step(v, .03, .05) * (1 - step(v, .07, .09)); line = bell(v - .80, .01); return dict(color=mix(GLOSS * (.9 + .1 * a)[..., None], BLACK, np.maximum(1 - step(v, .03, .05), .7 * line)), rough=.14 + .3 * line, high=-.001 * line + .001 * rim)
    out.append(Sheet('cuff', p, [('shinR', s), ('bootR', 1 - s)], (150, 150), cuff, True, inside=np.stack([0 * y + x0, y[::-1], 0 * y], 1)))
    for zz, tip in ((-.046, .004), (-.004, .004)):
        # Buckles: a silver ladder over the foot and a lever on its outside. In the game trousers hide them nearly always.
        a = np.linspace(-.75, 1.30, 10); hw, hi = np.interp(zz, z, half), np.interp(zz, z, high); mid = (hi + .0570) / 2; line = np.stack([x0 + power(np.sin(a), 2.75) * (hw + .0022), mid + power(np.cos(a), 2.75) * (hi - mid + .0022), zz + .010 * np.sin(a)], 1); g = np.array([0, 0, .0062]); o = np.stack([power(np.sin(a), 2.) * tip, power(np.cos(a), 2.) * tip, 0 * a], 1); p = np.stack([line - g, line - g * .8 + o, line + g * .8 + o, line + g]); out.append(Sheet('buckle', p, foot, (110, 24), lambda u, v, q: dict(color=np.broadcast_to(SILVER, u.shape + (3,)) * (.75 + .25 * (np.sin(u * 120) > -.2))[..., None], rough=.25, metal=.9), True, smooth=f'buckle{zz}', inside=line[len(line) // 2] * [1, 0, 1] + [0, .08, 0], edge=60))
    return out

# ------------------------------------------------------------------------------------------------------------ bindings

ORIGIN = 1.047 - .94      # where the table of the traced binding lies on the ski
BOX = (-.0830, -.4900 + ORIGIN, .0830, .1360 + ORIGIN)

def _round(p, r, n=3):
    """An outline with soft corners."""
    p = np.asarray(p, float); out = []
    for a, c, d in zip(np.roll(p, 1, 0), p, np.roll(p, -1, 0)):
        u, v = a - c, d - c; l = min(r, np.linalg.norm(u) * .45, np.linalg.norm(v) * .45); A, B = c + unit(u) * l, c + unit(v) * l
        for t in np.linspace(0, 1, n): out.append((1 - t) ** 2 * A + 2 * t * (1 - t) * c + t * t * B)
    return np.array(out)

def _even(name):
    """A traced part of the binding, the same on both sides of its middle, moved onto the ski."""
    return traced('binding', name)

def binding(b):
    """Seen from above it is the one on the sheet, point by point. How high each part is, the sheet doesn't say: the boot stands on it."""
    x0 = b.at('skiR')[0]; hold = [('skiR', 1)]; P = lambda *q: np.array(q, float) + [0, ORIGIN]; both = lambda q: np.vstack([np.array(q, float), (np.array(q, float) * [-1, 1])[::-1]]) + [0, ORIGIN]
    sh = dict(plate=both([(.0160, -.4838), (.0250, -.4790), (.0290, -.4580), (.0320, -.4250), (.0338, -.3900), (.0340, -.3600), (.0335, -.2900), (.0290, -.2640), (.0220, -.2560)]), lever=both([(.0140, -.4820), (.0215, -.4770), (.0225, -.4480), (.0175, -.4440)]), house=both([(.0150, -.4440), (.0170, -.4380), (.0175, -.3900)]), wing=P((.0165, -.4080), (.0250, -.4070), (.0320, -.3900), (.0455, -.3560), (.0478, -.3400), (.0410, -.3385), (.0345, -.3560), (.0230, -.3680)), band=both([(.0250, -.3880), (.0250, -.3640)]),
              bumper=both([(.0200, -.3640), (.0320, -.3560), (.0455, -.3390), (.0430, -.3320), (.0310, -.3420), (.0160, -.3490)]), block=both([(.0240, -.3460), (.0270, -.3120)]), pad=both([(.0330, -.3140), (.0330, -.2880)]), end=both([(.0290, -.2870), (.0270, -.2640), (.0210, -.2570)]), rail=both([(.0220, -.2600), (.0220, -.1620)]), front=both([(.0205, -.1690), (.0295, -.1620), (.0345, -.1200), (.0330, -.1070), (.0100, -.1040)]), mark=both([(.0242, -.1570), (.0242, -.1270)]),
              house2=both([(.0350, -.1020), (.0365, -.0600), (.0345, .0100), (.0300, .0560), (.0200, .0700)]), cup=both([(.0260, -.0900), (.0250, -.0620), (.0190, -.0560)]), heel=both([(.0250, -.0760), (.0265, -.0560), (.0190, -.0440), (.0190, -.0420)]), lever2=both([(.0365, -.0530), (.0350, -.0300), (.0300, .0120), (.0190, .0580), (.0120, .0680)]), tri=both([(.0285, -.0560), (.0255, -.0330), (.0140, .0100), (.0110, .0135)]), tail=both([(.0330, .0370), (.0310, .1200), (.0250, .1320)]))
    sh = {k: _round(v, .0055, 3) if k in ('plate', 'house2', 'lever2') else _round(v, .003 if k in ('wing', 'bumper') else .0045, 2) for k, v in sh.items()}; t = Drawing(BOX[0], BOX[1], BOX[2], BOX[3], .0003); on = {k: t.inside(v) for k, v in sh.items()}; on['wing2'] = t.inside(sh['wing'] * [-1, 1]); px = (332, 1252)
    leaf = [P(*[(np.sin(a) * r, -.4640 - np.cos(a) * r) for a, r in zip(np.radians([0, 14, 30, 48, 72, 92, 118, 140, 172, 180, 188, 220, 242, 268, 288, 312, 330, 346]), [.0108, .0058, .0088, .0060, .0112, .0056, .0100, .0038, .0034, .0098, .0034, .0038, .0100, .0056, .0112, .0060, .0088, .0058])])]; bone = lambda s: P(*[(np.cos(a) * r * s, -.4180 + np.sin(a) * r) for a, r in ((.66, .0090), (.90, .0090), (np.pi + .66, .0090), (np.pi + .90, .0090))]); marks_ = t.inside(*leaf, bone(1), bone(-1))
    dots = np.max([.0024 - np.hypot(*(np.stack(np.meshgrid(np.arange(t.size[1]) * t.step + BOX[0], np.arange(t.size[0]) * t.step + BOX[1]), 0) - np.array([x, y + ORIGIN])[:, None, None])) for x, y in ((.0060, -.4240), (-.0060, -.4240), (.0060, -.4120), (-.0060, -.4120))], 0); marks_ = np.maximum(marks_, dots)
    def paint(u, v, q):
        x, z = q[..., 0], q[..., 2]; f = {k: t.at(a, x, z) for k, a in on.items()}; zz = z - ORIGIN; a = noise(u.shape, 6, 57); c = np.broadcast_to(GRAPHITE, u.shape + (3,)) * (.9 + .25 * a)[..., None]; rough, metal, high, open_ = np.full(u.shape, .38), np.zeros(u.shape), np.zeros(u.shape), np.ones(u.shape)
        def lay(k, color, r=.3, m=0., up=.0008, line=.0011, edge=None):
            nonlocal c, rough, metal, high, open_
            i = step(f[k], -.0002, .0003); c = mix(c, color * (.92 + .14 * a)[..., None] if np.ndim(color) == 1 else color, i); rough = rough * (1 - i) + r * i; metal = metal * (1 - i) + m * i; dark = bell(f[k] + .0006, .0009) * (f[k] < 0); c = c * (1 - .75 * dark)[..., None]; high = high * (1 - .5 * i) + up * step(f[k], -.0002, line)
            if edge is not None: c = mix(c, edge, .8 * bell(f[k] - line * .9, .0007))
        pale = hexa('7d828c'); lay('plate', GRAPHITE, .42, edge=pale * .8); lay('block', BLACK, .5); lay('rail', hexa('1a2133'), .40, edge=pale * .55); lay('end', GRAPHITE, .4, edge=pale * .5); lay('lever', BLACK * 1.3, .35); lay('house', GRAPHITE * 1.15, .36, edge=pale * .6)
        for k in ('wing', 'wing2'): lay(k, SILVER, .26, .75, .0012)
        lay('bumper', BLACK, .55, up=.0015); lay('band', SILVER * 1.02, .22, .7, .001); lay('pad', SILVER * 1.02, .22, .7, .001); lay('front', GRAPHITE, .4, edge=pale); lay('mark', SILVER * 1.02, .22, .7, .001); lay('tail', GRAPHITE, .4, edge=pale * .7); lay('house2', GRAPHITE * .9, .38, edge=pale * 1.1); lay('cup', BLACK * .8, .6, up=-.002); lay('lever2', SILVER, .22, .8, .0014); lay('tri', GRAPHITE * 1.15, .36, edge=pale * .7); lay('heel', GRAPHITE * 1.25, .36, edge=pale * .9)
        notch = step(.0052 - np.abs(x), 0, .0006) * step(zz, .030, .032) * (1 - step(zz, .050, .058)); c = mix(c, GRAPHITE, notch); c = mix(c, BLACK, bell(zz - .0245, .0012) * (np.abs(x) < .011) * .9); metal = metal * (1 - notch)
        for y in (-.2745, .1050, -.0960):
            r = np.hypot(x, zz - y); o = 1 - step(r, .0058, .0066); i = 1 - step(r, .0017, .0023); c = mix(mix(c, hexa('dedee2'), o), BLACK, i); rough = np.where(o > .5, .3, rough)
        small = np.maximum(step(.0013 - np.abs(np.hypot(x, zz + .3752) - .0038), 0, .0005), step(.0008 - np.abs(np.hypot(x * .8, zz + .1420) - .0045), 0, .0005)); side = sum(step(.0011 - np.hypot(np.abs(x) - xx, zz - y), 0, .0005) for xx, y in ((.0150, -.3752), (.0265, -.2960), (.0180, -.1420))); c = mix(c, BLACK * 2, np.clip(small + side, 0, 1)); m = step(t.at(marks_, x, z), -.0002, .0003); c = mix(c, hexa('f0f0f3'), m); metal = metal * (1 - m)
        # At the right edge of the picture lie three plain colors for the sides of all parts.
        plain_ = step(x, .0585, .0590); which = [(SILVER * .9, .3, .7), (BLACK, .5, 0.), (GRAPHITE * .9, .4, 0.)]; k = np.clip(((zz + .48) / .2).astype(int), 0, 2); c = mix(c, np.array([w[0] for w in which])[k], plain_); rough = np.where(plain_ > .5, np.array([w[1] for w in which])[k], rough); metal = np.where(plain_ > .5, np.array([w[2] for w in which])[k], metal); high = high * (1 - plain_)
        return dict(color=c, rough=rough, metal=metal, high=high, open=np.maximum(t.at(shade(), x, z, 1.), .8 * plain_))
    def shade():
        """How much sky each spot sees, past what stands higher beside it."""
        import cv2
        x, z = (np.arange(t.size[1]) + .5) * t.step + BOX[0], (np.arange(t.size[0]) + .5) * t.step + BOX[1]; X, Z = np.meshgrid(x, z); tall = np.full(t.size, .016, np.float32)
        for o, h in heights: i = t.inside(o) > 0; tall[i] = np.maximum(tall[i], h(X[i], Z[i]) if callable(h) else h)
        out = np.ones(t.size, np.float32)
        for r in (.0012, .0030, .0070): out *= 1 - .42 * np.clip((cv2.GaussianBlur(tall, (0, 0), r / t.step) - tall) / r, 0, 1)
        return out
    top = lambda *q: (lambda x, z: np.interp(z - ORIGIN, *np.array(q).T)); out, heights = [], []
    def add(k, low, high, s=.0018, o=None): out.append(Plate(f'b_{k}{len(out)}', sh[k] if o is None else o, low, high, hold, BOX, px, paint, s, True, smooth=f'b_{k}{len(out)}', picture='binding', x0=x0, bare=2, wall=(.064, ORIGIN - .48 + .2 * {'wing': 0, 'band': 0, 'pad': 0, 'mark': 0, 'lever2': 0, 'bumper': 1, 'lever': 1}.get(k, 2) + .05))); heights.append((sh[k] if o is None else o, high))
    add('plate', .018, .0300, .003); add('rail', .018, .0300, .002); add('lever', .029, top((-.4838, .038), (-.447, .047)), .003); add('house', .029, top((-.444, .050), (-.39, .062)), .003); add('wing', .032, top((-.406, .058), (-.36, .067), (-.34, .063)), .004); add('wing', .032, top((-.406, .058), (-.36, .067), (-.34, .063)), .004, sh['wing'] * [-1, 1])
    add('band', .050, .0665, .002); add('bumper', .034, .0610, .003); add('pad', .0295, .0335, .0015); add('end', .0295, .0325, .002); add('front', .018, .0325, .003); add('mark', .0322, .0335, .001)
    back = top((-.100, .0330), (-.030, .0332), (-.016, .070), (.010, .080), (.050, .064), (.070, .054)); add('house2', .018, back, .004); add('tail', .018, top((.037, .046), (.13, .036)), .003); add('lever2', .030, top((-.053, .0345), (-.026, .0360), (-.016, .0770), (.010, .0890), (.066, .0690)), .003)
    for s in (-1, 1):
        # The brake: a wire from under the boot round the ski, and a black pad at its end.
        line = np.array([(.030, .0300, -.0700), (.044, .0310, -.0730), (.056, .0310, -.0690), (.0605, .0300, -.0560), (.0610, .0270, -.0400), (.0640, .0240, -.0200), (.0665, .0225, -.0100)]) * [s, 1, 1] + [x0, 0, ORIGIN]; d = unit(np.gradient(line, axis=0)); e = unit(np.cross(d, [0, 1., 0])); g = np.cross(d, e); q = np.linspace(0, 2 * np.pi, 7); out.append(Sheet('brake', line[:, None] + .0022 * (np.cos(q)[None, :, None] * e[:, None] + np.sin(q)[None, :, None] * g[:, None]), hold, (16, 40), lambda u, v, q: dict(color=np.broadcast_to(SILVER * .9, u.shape + (3,)), rough=.25, metal=.9), True, smooth=f'brake{s}', inside=line))
        o = _round(np.array([(.0595, -.0190), (.0745, -.0200), (.0765, .0), (.0755, .0230), (.0690, .0310), (.0615, .0250), (.0580, .0050)]) * [s, 1] + [0, ORIGIN], .006, 2); out.append(Plate(f'stop{s}', o, .0135, lambda x, z: np.interp(z - ORIGIN, [-.02, 0, .031], [.0250, .0300, .0230]), hold, (-.08, -.03 + ORIGIN, .08, .04 + ORIGIN), (30, 20), plain(BLACK, .45), .004, True, picture='stop', x0=x0))
    return out

# ---------------------------------------------------------------------------------------------------------------- skis

LEFT, RIGHT = (np.array(SHAPES[k]['half_width']).T for k in ('ski_left', 'ski_right'))

def skis(b):
    """1.8 m long and as wide as on the sheet: 17 cm behind the tip, 13 under the boot. Seen from above, the left one has the strokes
    and the right one the star. Seen from below it is the other way round, so there too they lie as on the sheet."""
    y = np.r_[0, .0012, .004, .009, .016, .026, .040, .060, .085, .115, .150, .190, .240, .300, .380, .480, .600, .740, .880, 1.02, 1.16, 1.30, 1.42, 1.52, 1.60, 1.66, 1.70, 1.730, 1.752, 1.768, 1.780, 1.788, 1.794, 1.7978, 1.8]; n = len(y); q = LEFT[0]; mean = (LEFT[1] + np.interp(q, *RIGHT)) / 2
    tip, tail = curve(np.sqrt(np.r_[0, q[:12]]), np.r_[0, mean[:12]]), curve(np.sqrt(np.r_[0, 1.8 - q[:10:-1]]), np.r_[0, mean[:10:-1]]); half = np.maximum(np.where(y < .7, tip(np.sqrt(np.minimum(y, .774))), tail(np.sqrt(np.minimum(1.8 - y, 1.02)))), .0035)
    low = curve([0, .02, .05, .09, .14, .20, .28, .40, .60, 1.45, 1.55, 1.61, 1.66, 1.72, 1.78, 1.80], [.102, .0965, .086, .070, .049, .027, .0095, .0015, 0, 0, .0022, .0080, .0170, .0330, .0530, .0600])(y); thick = curve([0, .05, .14, .28, .54, .89, 1.20, 1.52, 1.70, 1.80], [.0062, .0070, .0090, .0120, .0165, .0225, .0205, .0145, .0095, .0062])(y); z = y - .94
    k = np.clip((np.abs(z) - .2) / .62, 0, 1)[:, None]; out = []; at = 'ski_left', 'ski_right'
    def design(which):
        t = Drawing(-.095, 0, .095, 1.8, .0005); own = LEFT if which == 0 else RIGHT; names = [q for q, d in SHAPES[at[which]]['parts'].items() if d['color'].startswith('white') and q.startswith(('stroke', 'tail_long', 'tail_short'))]
        # Everything was traced on a ski of its own width. What ends at the edge there has to go over it here.
        def fit(p): k = p[:, 0] / np.interp(p[:, 1], *own); k = np.where(np.abs(k) > .88, k * 1.2, k); return np.stack([k * np.interp(p[:, 1], y, half), p[:, 1]], 1)
        white = [fit(soft(traced(at[which], q), 12)) for q in names]; star = fit(traced(at[1], 'star'))
        def straight(q):
            """A band goes straight across and ends at the edge: a line along its upper and one along its lower side."""
            p = fit(traced(at[which], q)); n_ = np.roll(p, -1, 0); p = np.concatenate([p + (n_ - p) * f for f in np.linspace(0, 1, 12, endpoint=False)]); p = p[np.abs(p[:, 0]) < .052]; c = np.polyfit(p[:, 0], p[:, 1], 1); up = p[:, 1] < np.polyval(c, p[:, 0])
            g = [np.polyfit(p[o, 0], p[o, 1], 2 if which and q == 'tip_band_2' else 1) for o in (up, ~up)]; x = np.linspace(-.094, .094, 13); return np.vstack([np.stack([x, np.polyval(g[0], x)], 1), np.stack([x, np.polyval(g[1], x)], 1)[::-1]]), g
        bands = {q: straight(q) for q in ('tip_band_1', 'tip_band_2', 'tail_band_1', 'tail_band_2', 'tail_band_3')}; x = np.linspace(-.094, .094, 13); between = lambda a, c: np.vstack([np.stack([x, np.polyval(bands[a][1][1], x)], 1), np.stack([x, np.polyval(bands[c][1][0], x)], 1)[::-1]]); navy = [between('tip_band_1', 'tip_band_2'), between('tail_band_1', 'tail_band_2'), between('tail_band_2', 'tail_band_3')]
        W, N, N2 = t.inside(*white, *[q[0] for q in bands.values()]), t.inside(*navy[:2]), t.inside(navy[2]); felt, one, two = (t.inside(outward(star, o)) for o in (0, .0044, .0066)) if which else (None, None, None)
        def paint(u, v, q):
            h = np.interp(v * 1.8, y, half); x, d = (u * 2 - 1) * h, v * 1.8; side = h - np.abs(x); end = np.minimum(d, 1.8 - d); a = noise(u.shape, 5, 72, stretch=(1, 9)); e = .00045; c = np.broadcast_to(SKI, u.shape + (3,)) * (.94 + .12 * a)[..., None]; w, m = t.at(W, x, d), t.at(N, x, d); c = mix(c, NAVY, step(m, -e, e)); c = mix(c, hexa('07207e'), step(t.at(N2, x, d), -e, e)); r = .36 + .08 * a
            white_ = step(w, -e, e)
            if which: f, o, l = (step(t.at(k_, x, d), -e, e) for k_ in (felt, one, two)); white_ = np.maximum(np.where(l > .5, 0, white_), np.maximum(f, l - o)); c = mix(c, NAVY, o * (1 - f))
            c = mix(c, WHITE * (.97 + .05 * a)[..., None], white_); rim = 1 - step(side, .0044, .0052); steel = 1 - step(side, .0014, .0022); c = mix(mix(c, WHITE, rim), STEEL, steel); return dict(color=c, rough=r * (1 - steel) + .25 * steel, metal=.9 * steel, high=.00035 * step(w, -.0004, .0008) * 1. - .0006 * bell(side - .0050, .0007))
        return paint
    drawn = [design(0), design(1)]; col = np.array([-1, -.975, -.92, -.5, 0, .5, .92, .975, 1]); dome = np.array([-.0016, -.0003, .0004, .0010, .0012, .0010, .0004, -.0003, -.0016])
    for s, name in ((-1, 'L'), (1, 'R')):
        x0 = b.at('ski' + name)[0]; hold = [('tip' + name, k * (z < 0)[:, None]), ('tail' + name, k * (z >= 0)[:, None]), ('ski' + name, 1 - k)]; up = 0 if s < 0 else 1; uv = lambda c, m: np.stack(np.broadcast_arrays((c[None] * m + 1) / 2, (y / 1.8)[:, None]), -1)
        p = np.stack([np.stack([x0 + col * h, l + t + dome * min(1, h / .04), np.full(len(col), zz)], -1) for zz, h, l, t in zip(z, half, low, thick)]); out.append(Sheet(f'top{name}', p, hold, (220, 1900), drawn[up], inside='y', grain=(SATIN, 3.2, 34, 1.), picture=f'ski{up}', uv=uv(col, 1)))
        c = np.array([-1, 0, 1.]); p = np.stack([np.stack([x0 + c * h, np.full(3, l), np.full(3, zz)], -1) for zz, h, l in zip(z, half, low)]); out.append(Sheet(f'base{name}', p, hold, (220, 1900), drawn[1 - up], inside='-y', grain=(SATIN, 3.2, 34, .6), bare=True, picture=f'ski{1 - up}', uv=uv(c, -1)))
        def wall(u, v, q): e = step(u, .70, .76); return dict(color=mix(mix(np.full(u.shape + (3,), 1.) * WHITE * .95, BLACK * 2, bell(u - .45, .12) * 0), STEEL, e), rough=.42 - .17 * e, metal=.9 * e)
        for o in (-1, 1): p = np.stack([np.stack([x0 + o * np.array([h, h]), np.array([l + t - .0016 * min(1, h / .04), l]), np.array([zz, zz])], -1) for zz, h, l, t in zip(z, half, low, thick)]); out.append(Sheet('wall', p, hold, (10, 300), wall, smooth=f'wall{name}{o}', inside='x' if o > 0 else '-x'))
    return out
