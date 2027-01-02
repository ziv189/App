# What the skier wears on the head: a round white helmet with a shooting star on both sides, goggles that reach from the brow
# to the cheek, their strap with a clip behind, a knitted mask and the knitted tube round the neck. Everything follows the
# lines traced from the owner's sheet (sheet_shapes.json), so the head has its own table: x to the right, y up and z backward,
# in meters, from the middle of the helmet.
import numpy as np
from scipy.interpolate import PchipInterpolator as curve
import skier_gear_range as range_
from skier_gear_kit import KNIT, WOVEN, Drawing, Sheet, bell, hexa, mix, noise, power, soft, step, traced, unit

WHITE, BLACK, NAVY, INK = (hexa(h) for h in ('e9e9f2', '06070b', '0e1c56', '10226e'))
LOW = .0090     # a camera at the height of the hips sees what is nearer to it, brow, goggles and ears, this much too high. So they sit lower than the lines of the sheet
MIDDLE = np.array([0, .1495, .0171]); TOP = .0762      # where that table lies, from the joint of the head, and how high the crown is above it

def placed(b, p):
    """From the table of the head to the skeleton. On the sheet the head looks down by one degree."""
    c, s = np.cos(np.radians(1)), np.sin(np.radians(1)); q = np.asarray(p, float) + MIDDLE; return np.stack([q[..., 0], c * q[..., 1] - s * q[..., 2], s * q[..., 1] + c * q[..., 2]], -1) + b.at('head')

# How wide the helmet is, and how far it goes to the front and to the back, at each depth below the crown.
_d = np.sqrt([0, .0015, .0065, .0106, .0173, .0263, .0352, .0442, .0532, .0644, .0756, .0868, .098, .112, .13, .15, .165, .18, .19, .205])
_wide = curve(_d, [0, .0172, .0352, .0446, .0562, .0696, .0788, .0858, .0906, .0950, .0981, .1000, .1012, .1018, .1022, .1020, .1005, .0970, .0935, .087])
_front = curve(_d, [0, .0180, .0365, .0460, .0605, .0775, .0912, .1020, .1094, .1164, .1213, .1246, .1270, .1302, .1315, .131, .130, .128, .126, .122])
_back = curve(_d, [0, .0180, .0370, .0470, .0610, .0760, .0885, .0985, .1055, .1125, .1170, .1200, .1222, .1240, .1250, .1245, .1225, .1185, .1155, .109])

def shell(t, d, more=0.):
    """A point of the helmet: `t` round it from the front, `d` below the crown, `more` outside of it."""
    t, d = np.broadcast_arrays(np.asarray(t, float), np.asarray(d, float)); k = np.sqrt(np.maximum(d, 0)); s, c = power(np.sin(t), 2.45), power(np.cos(t), 2.45); z = np.where(c > 0, _front(k), _back(k)); return np.stack([s * (_wide(k) + more), TOP - d + 0 * k, -c * (z + more)], -1)

_deg = [0, 20, 35, 46, 56, 63, 69, 75, 83, 92, 101, 111, 120, 131, 141, 152, 166, 180]
RIM = curve(np.radians(_deg), np.array([.0947, .0955, .0980, .1012, .1070, .1145, .1270, .1440, .1600, .1720, .1850, .1960, .2000, .1985, .1945, .1880, .1805, .1770]) + LOW * np.array([1.05, 1.05, 1.05, 1, 1, 1, 1, .95, .9, .9, .9, .85, .8, .7, .5, .3, .1, 0]))       # how far down the white shell goes

def on_shell(p, side=1):
    """For a spot seen from above, x and z: how deep below the crown the helmet is there."""
    d = np.linspace(1e-5, .2, 400); k = np.sqrt(d); x, z = np.abs(p[0]), p[1]; r = (x / _wide(k)) ** 2.3 + (abs(z) / np.where(z < 0, _front(k), _back(k))) ** 2.3; return float(np.interp(-1, -r, d))

def slot(q, a, b, r, lens=1.):
    """How far a spot is inside of a long hole from a to b with round ends. Points in the table of the head."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip(((q - a) @ d) / (d @ d), 0, 1); return r * (1 - (1 - lens) * np.abs(2 * t - 1) ** 2) - np.linalg.norm(q - a - t[..., None] * d, axis=-1)

def spot(x, z): return np.array([x, TOP - on_shell((x, z)), z])
def spot_y(x, y, back=False):
    """The same for a spot given by how far aside and how high it is."""
    k = np.sqrt(TOP - y); z = (1 - min(1, abs(x) / float(_wide(k))) ** 2.45) ** (1 / 2.45); return np.array([x, y, z * float(_back(k)) if back else -z * float(_front(k))])

SLOTS = [(spot(.0235, -.0455), spot(.0590, -.0440), .0078, .70), (spot(.0300, .004), spot(.0510, .043), .0074, .70),        # on top
         (spot_y(.0415, -.0060 - LOW), spot_y(.0700, -.0118 - LOW), .0037, 1.), (spot_y(.0330, .0135, True), spot_y(.0600, .0055, True), .0044, 1.)]      # over the rim, and behind

def _helmet(b, hold):
    n = 56; t = np.linspace(0, np.pi, n // 2 + 1); k = np.r_[1e-4, np.linspace(0, 1, 20)[1:] ** 1.6]; low = RIM(t); p = shell(t[None], k[:, None] * low[None])
    # Under the rim it goes in, and then up: whoever looks in from below sees black foam.
    edge = p[-1]; n_ = unit(edge * [1, 0, 1]); rows = [edge + n_ * o + [0, y, 0] for o, y in ((-.0010, -.0016), (-.0035, -.0024), (-.0070, -.0018), (-.0095, .010), (-.0160, .026))]; rows.append(edge * [0, 1, 0] + [0, .026, 0]); p = np.concatenate([p, rows]); white = (len(k) + .35) / (len(p) - 1)
    # In the side view of the sheet the star lies behind the ear, in the big picture over it. Here it lies between the two.
    star = Drawing(-.06, -.06, .13, .05); ink_ = star.inside(soft(traced('helmet_star', 'ink'), 20), cut=[traced('helmet_star', 'star_corners')])
    arc = curve([0, .016, .031, .044, .058, .068, .078, .087, .1], [.024, .023, .0205, .0165, .010, .002, -.006, -.017, -.040])
    def paint(u, v, q):
        x, y, z = (q[..., i] for i in range(3)); hole = np.max([slot(q, *s) for s in SLOTS], 0); inside = step(hole, -.0004, .0004); lip = bell(hole + .0011, .0011); liner = step(v, white - .004, white + .004)
        ink = step(star.at(ink_, (z + .044 - .078) / .94 + .078, (-y - .8 * LOW + .012) / .94 - .012), -.00026, .00026) * (np.abs(x) > .02); below = np.where(z > .012, arc(np.minimum(np.abs(x), .1)) - y, -1); part = step(below, -.0004, .0006) * step(z, .030, .060); line = bell(below, .0007) * step(z, .030, .060)
        ear = step(-y - .8 * LOW, .0972, .0982) * step(z, -.01, .0) * (1 - step(z, .104, .108)); seam = bell(-y - .8 * LOW - .0975, .0008) * step(z, -.01, .0) * (1 - step(z, .104, .108)); far = np.hypot(z - .0705, y + .1065 + .8 * LOW); knob, ring = 1 - step(far, .0043, .0049), bell(far - .0054, .0006); screw = 1 - step(np.hypot(x, y - .036) + 9 * (z < 0), .0010, .0016)
        a = noise(u.shape, 5, 5); c = WHITE * (.985 + .015 * a[..., None]); c = mix(c, c * .93, ear); c = mix(c, INK, ink * (1 - ear)); c = mix(c, c * .42, np.maximum(line * .8, seam * .9)); c = mix(c, hexa('3a3d46'), np.maximum(screw, ring * .35)); c = mix(c, BLACK, np.maximum(np.maximum(inside, liner), knob))
        return dict(color=c, rough=mix(np.full(u.shape + (1,), .22), np.array([.75]), np.maximum(inside, liner))[..., 0] + .03 * (a - .5) - .05 * knob, high=-.0042 * step(hole, -.0016, .0026) + .0005 * lip + .0011 * part - .0008 * seam + .0016 * knob * np.sqrt(np.maximum(0, 1 - (far / .0049) ** 2)) + .00012 * ink, open=1 - .8 * inside)
    return [Sheet('helmet', placed(b, p), hold, (1000, 620), lambda u, v, q: paint(u, v, _table(b, q)), True, inside=placed(b, np.zeros(3)), edge=70)]

def _table(b, q):
    c, s = np.cos(np.radians(1)), np.sin(np.radians(1)); q = q - b.at('head'); return np.stack([q[..., 0], c * q[..., 1] + s * q[..., 2], -s * q[..., 1] + c * q[..., 2]], -1) - MIDDLE

# ---------------------------------------------------------------------------------------------------------- goggles

# The goggles from the front, one half of them: how far aside, how high the glass begins and how low it ends (down from the middle
# of the helmet). Traced from both halves of the standing figure and made even. Its corners are round, see `_around`.
GLASS = np.array([(0, .0285, .0895), (.006, .0286, .0907), (.012, .0287, .0948), (.018, .0288, .1012), (.024, .0290, .1076), (.032, .0293, .1135), (.042, .0299, .1166), (.052, .0307, .1168), (.064, .0322, .1146), (.074, .0340, .1112), (.0842, .0365, .1070)]) + [0, LOW, LOW]
# The glass is a piece of a cylinder. Its line from above, from the nose to the temple and on along the head: steps, aside, ahead.
_t = np.linspace(0, np.pi / 2, 400); _x, _z = .0838 * np.sin(_t) ** (2 / 2.35), -.0560 - .0735 * np.cos(_t) ** (2 / 1.9); _x, _z = np.r_[_x, .0846, .0862], np.r_[_z, -.046, -.026]; _way = np.r_[0, np.cumsum(np.hypot(np.diff(_x), np.diff(_z)))]
SIDE = float(_way[399]) - .0060      # so far the glass goes, measured along its bow

def bow(a, y, more=0., back=0.):
    """A spot on the front of the goggles, `a` along the bow and `y` down. It leans back a little above and below."""
    a = np.asarray(a, float); k = np.abs(a); x, z = np.interp(k, _way, _x), np.interp(k, _way, _z); k2, k1 = np.minimum(k + .002, _way[-1]), np.maximum(k - .002, 0); tx, tz = np.interp(k2, _way, _x) - np.interp(k1, _way, _x), np.interp(k2, _way, _z) - np.interp(k1, _way, _z); l = np.hypot(tx, tz) + 1e-9
    return np.stack([np.sign(a) * (x + more * tz / l), -np.asarray(y, float) + 0 * a, z - more * tx / l + .010 * ((y - .068 - LOW) / .046) ** 2 * (1 - np.clip(k / SIDE, 0, 1) ** 3) + back], -1)

def _edges(a):
    """Where the glass begins and ends, `a` along the bow."""
    a = np.abs(a); x = np.interp(a, _way, _x); top, low = (curve(GLASS[:, 0], GLASS[:, i])(np.minimum(x, .0842)) for i in (1, 2)); up, down = .0215, .0255; c = lambda r: r - np.sqrt(np.maximum(0, r * r - np.clip(a - (SIDE - r), 0, r) ** 2)); return top + c(up), low - c(down)

def _around(n=74):
    """The edge of the glass as one loop, and the way out of it, on the unrolled bow."""
    a = np.linspace(-SIDE, SIDE, 3000); top, low = _edges(a); p = np.concatenate([np.stack([a, top], 1), np.stack([a, low], 1)[::-1]]); p = np.vstack([p, p[:1]]); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    q = np.stack([np.interp(np.linspace(0, d[-1], n + 1), d, p[:, k]) for k in (0, 1)], 1); t = np.roll(q[:-1], -1, 0) - np.roll(q[:-1], 1, 0); t = unit(np.vstack([t, t[:1]])); return q, np.stack([t[:, 1], -t[:, 0]], 1)

def _goggles(b, hold):
    out = []; m = 30; a = np.sin(np.linspace(-np.pi / 2, np.pi / 2, m + 1)); a = np.sign(a) * np.abs(a) ** .80 * SIDE * .9995; T, L = _edges(a); k = np.linspace(0, 1, 9)[:, None]; y = T + (L - T) * k; A = np.tile(a, (9, 1)); box = (T.min() - .004, L.max() + .004)
    out.append(Sheet('lens', placed(b, bow(A, y)), hold, (1060, 460), range_.paint, inside='-z', uv=np.stack([A / SIDE * .46 + .5, (y - box[0]) / (box[1] - box[0])], -1)))
    # The frame: a flat rim round the glass, then a wall that goes back to the face and grows deeper toward the temples.
    q, grow = _around(); side = np.clip(np.abs(q[:, 0]) / SIDE, 0, 1) ** 4; mid = np.array([[0, -.068, -.05]])
    at = lambda off, more, back: bow(q[:, 0] + grow[:, 0] * off, q[:, 1] + grow[:, 1] * off, more, back)
    rows = [at(-.0032, -.0006, .0022), at(.0002, .0014, 0), at(.0022, .0024, 0), at(.0044, .0010, 0), at(.0048, -.0006, .0010), at(.0048, -.0030, .0045 + .003 * side), at(.0044, -.0050, .0085 + .007 * side), at(.0012, -.0070, .020 + .006 * side), at(-.003, -.0100, .040 - .010 * side)]; p = np.array(rows)
    def frame(u, v, q):
        r = v * (len(rows) - 1); face, foam = step(r, .9, 1.15) * (1 - step(r, 3.5, 4.2)), step(r, 5.9, 6.2); c = mix(mix(np.full(u.shape + (3,), 1.) * hexa('060a24'), hexa('0e1d5e'), face * (1 - .8 * step(r, 2.6, 3.2))), BLACK, np.maximum(foam, 1 - step(r, .7, 1.))); g = bell(r - 4.6, .22)
        return dict(color=mix(c, c * .25, g), rough=.34 + .1 * (1 - face) + .5 * foam, high=-.0006 * g)
    out.append(Sheet('frame', placed(b, p), hold, (420, 72), frame, inside=placed(b, mid[0]), edge=60))
    # The strap: woven, one piece from the frame round the helmet to the clip behind.
    n = 28; t = np.r_[np.radians(66), np.linspace(np.radians(69), np.pi, n - 1)]; mid_ = np.interp(np.degrees(t), [66, 90, 130, 180], [.0835, .0800, .0755, .0650]); wide = np.interp(np.degrees(t), [66, 100], [.0215, .0228]); rows = []
    for g, o in ((-1, .0006), (-.965, .0032), (-.6, .0037), (0, .0038), (.6, .0037), (.965, .0032), (1, .0006)): y = mid_ + g * wide; rows.append(shell(t, TOP + y, o))
    p = np.array(rows); g = np.array([-1, -.965, -.6, 0, .6, .965, 1])[:, None]; near = np.r_[0, np.ones(n - 1)][None, :, None]; join = np.stack([np.full((7, n), .0835), -(mid_[None] + g * wide[None]), np.full((7, n), -.0585)], -1); p = p * near + join * (1 - near)
    def band(u, v, q):
        edge = bell(np.minimum(v, 1 - v) - .075, .018); stitch = bell(np.minimum(v, 1 - v) - .125, .014) * (np.sin(u * 2 * np.pi * 62) > -.3); hem = step(np.abs(v - .5), .415, .44); return dict(color=NAVY * (1 + .25 * hem - .45 * edge + .55 * stitch)[..., None], rough=.82, high=-.0003 * edge + .0002 * hem + .0003 * stitch)
    out.append(Sheet('strap', placed(b, p), hold, (420, 64), band, True, inside=placed(b, np.zeros(3)), grain=(WOVEN, 13, 2.5, 1.), edge=70))
    # The clip: silver wire round a black plate, and the loose end of the strap below it.
    z = -float(shell(np.pi, TOP + .064)[2]); c = np.array([0, -.0635, -z]) * [1, 1, 1]; w, h_, r = .0175, .0285, .0052; a = np.linspace(0, np.pi / 2, 5); loop = np.array([(sx * (w - r) + r * np.cos(o + a_), sy * (h_ - r) + r * np.sin(o + a_)) for sx, sy, o in ((1, 1, 0), (-1, 1, np.pi / 2), (-1, -1, np.pi), (1, -1, 1.5 * np.pi)) for a_ in a]); loop = np.vstack([loop, loop[:1]]); bend = lambda x: .0062 - 3.6 * x ** 2
    line = np.stack([loop[:, 0], c[1] + loop[:, 1], c[2] + bend(loop[:, 0]) + .25 * (loop[:, 1]) * 0], 1); d = unit(np.roll(line[:-1], -1, 0) - np.roll(line[:-1], 1, 0)); d = np.vstack([d, d[:1]]); e = unit(np.cross(d, [0, 0, 1.])); q = np.linspace(0, 2 * np.pi, 7); tube = line[:, None] + .0017 * (np.cos(q)[None, :, None] * e[:, None] + np.sin(q)[None, :, None] * np.array([0, 0, 1.]))
    out.append(Sheet('wire', placed(b, tube), hold, (24, 120), lambda u, v, q: dict(color=np.full(u.shape + (3,), .56), rough=.26, metal=1.), inside=placed(b, line)))
    def tongue(name, x, ys, lift, color, rough):
        X = np.r_[-x, np.linspace(-x, x, 5), x]; Y = np.r_[ys[0], np.linspace(*ys, 4), ys[1]]; l = lambda i, j: lift * (0 < i < 5) * (0 < j < 6); p = np.array([[(x_, c[1] + y_, c[2] + bend(x_) - .0062 + l(i, j)) for j, x_ in enumerate(X)] for i, y_ in enumerate(Y)])
        return Sheet(name, placed(b, p), hold, (40, 64), lambda u, v, q: dict(color=np.broadcast_to(color, u.shape + (3,)) * (1 - .35 * bell(np.minimum(u, 1 - u) - .17, .06))[..., None], rough=rough), inside='z', edge=50, grain=(WOVEN, 2, 3, .6))
    out += [tongue('plate', .0168, (.0290, -.0290), .0056, BLACK * 1.3, .45), tongue('over', .0120, (.0256, -.0256), .0084, NAVY, .82), tongue('end', .0135, (-.0270, -.0395), .0066, BLACK * 1.6, .8)]
    return out

# -------------------------------------------------------------------------------------------------------------- knitted

def _mask(b, hold):
    """Over nose and chin down to a soft edge that lies on the tube round the neck, and up under goggles and helmet."""
    n = 48; t = np.linspace(-np.pi, np.pi, n + 1); away = np.abs(t); low = curve(np.radians([0, 20, 38, 55, 75, 95, 120, 180]), [-.2000, -.1965, -.1840, -.1650, -.1420, -.1230, -.1080, -.1020])(away); k = np.linspace(0, 1, 15)
    h = np.array([-.045, -.060, -.085, -.110, -.125, -.134, -.150, -.165, -.180, -.190, -.2002]); wide = curve(h[::-1], [.0560, .0600, .0655, .0722, .0788, .0826, .0838, .0845, .0838, .0820, .080]); front = curve(h[::-1], [.0830, .0900, .0945, .0975, .1020, .1075, .1110, .1135, .1095, .1000, .096]); back = curve(h[::-1], [.0700, .0730, .0760, .0790, .0820, .0850, .0870, .0890, .0910, .0930, .093])
    y = -.050 + (low + .050)[None] * k[:, None]; s, c = power(np.sin(t), 2.15), power(np.cos(t), 2.15); sag = .0022 * np.sin(away * 3.1 + 42 * y) * step(away[None], .5, 1.2); p = np.stack([s * (wide(y) + sag), y, -c * np.where(c > 0, front(y) + sag, back(y))], -1)
    edge = p[-1]; n_ = unit(edge * [1, 0, 1] - [0, 0, 0]); p = np.concatenate([p, [edge - n_ * .0025 + [0, -.0026, 0], edge - n_ * .0080 + [0, -.0016, 0], edge - n_ * .016 + [0, .006, 0]]]); seam = curve([-.20, -.172, -.160, -.145, -.128, -.110, -.05], [.044, .0485, .0575, .0660, .0715, .0745, .076])
    def knit(u, v, q):
        q = _table(b, q); yy = np.clip(q[..., 1], -.2, -.05); way = lambda x_: np.arcsin(np.clip(x_ / wide(yy), 0, 1) ** (2.15 / 2)) * .085; line = way(np.abs(q[..., 0])) - way(seam(yy)); on = (q[..., 2] < 0) * step(-q[..., 1], .10, .112) * (1 - step(-q[..., 1], .172, .182)); a = noise(u.shape, 6, 21); edge = bell(v - .815, .018)
        groove = bell(line, .0011) * on; welt = bell(line - .0026, .0016) * on; c = hexa('e9e5e6') * (.95 + .07 * a)[..., None] * (1 - .30 * groove + .03 * welt - .10 * edge)[..., None]; return dict(color=c, rough=.93, high=-.0006 * groove + .0005 * welt - .0006 * edge)
    return Sheet('mask', placed(b, p), [('head', 1)], (640, 300), knit, inside=placed(b, np.array([0, -.11, 0])), grain=(KNIT, 33, 10, 1.))

def _neck(b):
    """The tube round the neck, pushed together into soft rolls that climb from the throat to the ears."""
    n = 40; t = np.linspace(-np.pi, np.pi, n + 1); y = np.linspace(-.100, -.318, 21); T, Y = np.meshgrid(t, y); away = np.abs(T)
    def rolls(T, Y):
        a = np.abs(T); climb = .064 * (1 - np.cos(a)) * .5 + .016 * np.sin(T + .9); q = (Y - climb + .005 * np.sin(2 * T + 1.3) + .002 * np.sin(5 * T)) / .043; f = q - np.floor(q); hill = np.sin(np.pi * np.clip(f, 0, 1) ** .62) ** .9; one = np.floor(q); each = .45 + .55 * np.sin(1.3 * T + 2.4 * one + .5) ** 2; return .0048 * each * (hill - .55) * step(-Y, .12, .17) * (.35 + .65 * step(a, .25, 1.1)) * (1 - .6 * step(-Y, .27, .31))
    r = rolls(T, Y); g = lambda k: np.interp(-Y, [.10, .15, .19, .23, .27, .318], k); s, c = power(np.sin(T), 2.05), power(np.cos(T), 2.05)
    p = np.stack([s * (g([.064, .0655, .0660, .0660, .0680, .0740]) + r), Y + 0 * T, -c * (np.where(c > 0, g([.060, .068, .0790, .0890, .0890, .0790]), g([.080, .080, .0785, .0790, .0810, .0860])) + r) + .002], -1)
    def knit(u, v, q):
        T, Y = u * 2 * np.pi - np.pi, -.100 - .218 * v; r = rolls(T, Y); a = noise(u.shape, 6, 22); dip = np.clip(-r / .0030, 0, 1); return dict(color=hexa('e9e5e6') * (.95 + .07 * a)[..., None] * (1 - .30 * dip)[..., None], rough=.93, high=r * .35)
    k = step(-y, .100, .185)[:, None]; d = step(-y, .215, .318)[:, None]; return Sheet('neck', placed(b, p), [('head', 1 - k), ('neck', k * (1 - .85 * d)), ('chest', k * .85 * d)], (480, 240), knit, inside=placed(b, np.stack([0 * y, y, 0 * y], 1)), grain=(KNIT, 29, 13.5, 1.))

def _pads(b, hold):
    """Black foam that looks out under the helmet, from behind the ears to the nape."""
    t = np.radians(np.linspace(116, 158, 9)); rows = [shell(t, d, o) for d, o in (((RIM(t) - .012), -.0070), (RIM(t) + np.interp(np.degrees(t), [116, 124, 136, 150, 158], [0, .010, .016, .010, .0]), -.0085), (RIM(t) + np.interp(np.degrees(t), [116, 124, 136, 150, 158], [.001, .014, .020, .013, .001]), -.0125), (RIM(t) - .004, -.0200))]
    return Sheet('pad', placed(b, np.array(rows)), hold, (48, 32), lambda u, v, q: dict(color=np.broadcast_to(BLACK * 1.4, u.shape + (3,)), rough=.7), True, inside=placed(b, np.zeros(3)))

def head(b):
    hold = [('head', 1)]; return _helmet(b, hold) + _goggles(b, hold) + [_mask(b, hold), _neck(b), _pads(b, hold)]
