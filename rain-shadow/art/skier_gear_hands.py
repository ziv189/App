# Padded gloves of smooth blue leather: a broad pad over the back of the hand, fingers of three panels with a seam across the
# middle joint and piping along the sides, and a strong thumb. This is the right one, hanging open: palm toward the thigh,
# thumb ahead. Two more bones for each hand close the fingers round a ski (src/view/real/skierbends.js): `bend` at the knuckles,
# `curl` at the next joint.
import numpy as np
from scipy.interpolate import PchipInterpolator as curve
from skier_gear_kit import LEATHER, Sheet, bell, hexa, mix, noise, power, step, unit

BLUE, PIPE = hexa('12299a'), hexa('3c56c8')
KNUCKLE, JOINT = -.082, -.110      # under the wrist, as in skier_bones.py

def leather(u, seed, color=BLUE):
    a = noise(u.shape, 5, seed); return dict(color=color * (.90 + .20 * a)[..., None], rough=.42 + .10 * (a - .5), high=np.zeros(u.shape))

def sewn(d, line, pipe=None):
    """A seam: a groove where two panels meet. `pipe`: a thin rolled edge, a little lighter because it is worn."""
    d['color'] = d['color'] * (1 - .42 * np.clip(line, 0, 1))[..., None]; d['high'] = d['high'] - .0011 * line
    if pipe is not None: d['color'] = mix(d['color'], PIPE, .75 * np.clip(pipe, 0, 1)); d['high'] = d['high'] + .0010 * pipe
    return d

def tube(line, side, r, wide, n, q):
    """A bent bar. `side`: the arrow along which it is wider than thick."""
    line = np.asarray(line, float); d = unit(np.gradient(line, axis=0)); a = unit(side - d * (d @ side)[:, None]); e = np.cross(d, a); t = np.pi / 2 + np.arange(n + 1) * 2 * np.pi / n; c, s = power(np.cos(t), q), power(np.sin(t), q)
    return line[:, None] + c[None, :, None] * a[:, None] * (r * wide)[:, None, None] - s[None, :, None] * e[:, None] * r[:, None, None]

def hands(b):
    w = b.at('handR'); out = []; hand = [('fistR', 1)]; z_ = np.array([0, 0, 1.])
    # The hand itself: height over the wrist, away from the thigh, half as thick, half as wide, toward the back.
    k = np.array([(.060, .006, .0260, .0300, 0), (.034, .003, .0310, .0360, 0), (.016, 0, .0335, .0400, 0), (.004, .001, .0335, .0425, 0), (-.018, .002, .0300, .0465, 0), (-.042, .004, .0275, .0510, .001), (-.058, .005, .0235, .0530, .002), (-.068, .004, .0195, .0528, .002), (-.076, .003, .0150, .0510, .002), (-.082, .002, .0060, .0470, .002)])
    line = np.stack([k[:, 1], k[:, 0], k[:, 4]], 1) + w; p = tube(line, z_, k[:, 2], k[:, 3] / k[:, 2], 18, 2.5); free = step(-k[:, 0], -.055, .0)[:, None]
    def back(u, v, q):
        d = leather(u, 31); x, y, z = q[..., 0] - w[0], q[..., 1] - w[1], q[..., 2] - w[2]; out_ = step(x, .004, .012); cuff = bell(y + .004, .0011) + bell(y - .020, .0009) * .5; side = (1 - out_) * bell(np.abs(x - .001), .0010); return sewn(d, np.maximum(cuff, side) + bell(y + .030, .0011) * (1 - out_) * (z < .0), np.exp(-((x - .006) / .0011) ** 2) * (y < -.006))
    out.append(Sheet('palm', p, [('fistR', free), ('handR', 1 - free)], (280, 240), back, True, smooth='glove', inside=line, grain=(LEATHER, 13, 9, .5)))
    # The pad over the back of the hand: one large one, and a low one toward the wrist.
    def pad(name, y0, y1, z0, z1, thick, px, cut):
        """`y0` to `y1` down the hand, `z0` to `z1` across it. Its rim is rolled, and it lies on the curve of the hand."""
        side = lambda l: np.r_[0, .0006, .0022, .0050, np.linspace(.0050, l - .0050, 5)[1:-1], l - .0050, l - .0022, l - .0006, l]; v, u = np.meshgrid(side(y0 - y1), side(z1 - z0), indexing='ij'); rim = lambda a, l: np.minimum(a, l - a); corner = lambda a, c, l: .0035 * np.maximum(0, 1 - rim(c, l) / .0035) ** 2
        y = y0 - v; z = (z0 + u) * np.interp(y, k[::-1, 0], k[::-1, 3]) / .0525; y = y + np.sign(v - (y0 - y1) / 2) * corner(v, u, z1 - z0) * (rim(v, y0 - y1) < .004); z = z + np.sign((z1 - z0) / 2 - u) * corner(u, v, y0 - y1) * (rim(u, z1 - z0) < .004); y = y - cut * .0065 * (1 - ((z - (z0 + z1) / 2) / .046) ** 2) * v / (y0 - y1); e = np.minimum(rim(v, y0 - y1), rim(u, z1 - z0))
        r = lambda f: np.interp(y, k[::-1, 0], k[::-1, f]); base = r(1) + r(2) * (1 - np.abs(np.clip((z - r(4)) / r(3), -1, 1)) ** 2.5) ** (1 / 2.5); up = np.sqrt(np.clip(1 - (1 - np.clip(e / .0050, 0, 1)) ** 2, 0, 1)); p = np.stack([base - .0025 + up * (thick + .0025), y, z], -1) + w; dv, du = side(y0 - y1), side(z1 - z0)
        def paint(a, c, q):
            V, U = np.interp(c, np.linspace(0, 1, len(dv)), dv), np.interp(a, np.linspace(0, 1, len(du)), du); d = leather(a, 33); d['color'] = d['color'] * 1.05; f = np.minimum(rim(V, y0 - y1), rim(U, z1 - z0)); return sewn(d, cut * bell(U - .30 * (z1 - z0) - .004 * np.sin(V * 40), .0009) * (f > .005) + .8 * bell(f - .0012, .0009), bell(f - .0046, .0010))
        return Sheet(name, p, hand, px, paint, True, inside='x', grain=(LEATHER, 9, 5, .45))
    out += [pad('plate_hand', -.010, -.0745, -.0450, .0485, .0038, (240, 190), 1.), pad('low_hand', .014, -.0068, -.0390, .0415, .0020, (190, 60), 0.)]
    # Four fingers, each a row of panels that bends a little more at every joint.
    def finger(z, long, big, first, spread, y0):
        s = np.r_[np.linspace(0, .88, 11), .925, .960, .985, 1]; m = len(s); a = np.radians(np.interp(s, [0, .34, .44, .62, .72, 1], [first, first + 2, first + 13, first + 16, first + 27, first + 31])); line = np.zeros((m, 3)); line[0] = w + [.002, KNUCKLE + y0, z]
        for i in range(1, m): line[i] = line[i - 1] + long * (s[i] - s[i - 1]) * np.array([-np.sin(a[i]), -np.cos(a[i]) * np.cos(spread), np.cos(a[i]) * np.sin(spread)])
        r = np.interp(s, [0, .10, .30, .38, .46, .62, .75, .88, .925, .960, .985, 1], [.0135, .0130, .0122, .0115, .0119, .0116, .0111, .0104, .0094, .0076, .0049, .0010]) * big; p = tube(line, z_, r, 1.02, 8, 2.7); one, two = step(s, .10, .30)[:, None], step(s, .42, .58)[:, None]
        def tip(u, v, q):
            d = leather(u, 35); across = bell((v - .48) * long - .0008, .0008); sides = np.minimum(np.abs(u - .155), np.abs(u - .845)) * .062; d['high'] = d['high'] + .0009 * step(.155 - np.minimum(u, 1 - u), .0, .03) * step(v, .04, .08); return sewn(d, .7 * across + .5 * bell(sides - .0016, .0008), np.maximum(.8 * bell(sides, .0009) * step(v, .03, .06), bell((v - .48) * long + .0010, .0007) * (np.abs(u - .5) > .05)))
        return Sheet('finger', p, [('fistR', 1 - one), ('bendR', one * (1 - two)), ('curlR', one * two)], (170, 240), tip, True, smooth=f'finger{z}', inside=line, grain=(LEATHER, 7, 9, .5))
    for z, long, big, first, spread, y0 in ((-.0385, .088, 1.10, 5, -.05, .024), (-.0125, .100, 1.16, 6, -.01, .020), (.0140, .096, 1.14, 7, .03, .020), (.0390, .081, 1.04, 8, .08, .024)): out.append(finger(z, long, big, first, spread, y0))
    line = np.array([(.004, -.012, -.026), (-.001, -.022, -.040), (-.007, -.034, -.054), (-.0125, -.048, -.0645), (-.0175, -.062, -.0715), (-.022, -.076, -.0755), (-.0255, -.089, -.0770), (-.0280, -.099, -.0770), (-.0295, -.105, -.0765), (-.0300, -.108, -.0760)]) + w; r = np.array([.0170, .0188, .0182, .0168, .0156, .0150, .0140, .0116, .0080, .0015])
    def thumb(u, v, q): d = leather(u, 37); cross = bell((v - .36 - .10 * np.cos(u * 2 * np.pi)) * .11, .0009) + .8 * bell((v - .60) * .11, .0009); sides = np.minimum(np.abs(u - .17), np.abs(u - .83)) * .09; return sewn(d, cross, bell(sides, .0010))
    out.append(Sheet('thumb', tube(line, np.array([-.8, 0, .6]), r, 1.0, 12, 2.3), hand, (190, 200), thumb, True, smooth='thumb', inside=line, grain=(LEATHER, 9, 9, .5))); return out
