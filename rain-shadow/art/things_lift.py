# The Button lift: lattice towers with wheels at their heads, platters on springy poles, the drive at its foot and the
# wheel at its top. How high each tower is and where the cable runs comes from the simulation.
#
#   python art/things_lift.py <folder for the game> [picture to look at] [which one]

import sys
from things_kit import *
from things_hut import door, window

GREEN = (.030, .046, .040)   # old lift paint, nearly black
RUBBER = (.012, .012, .013)
GREASE = (.006, .005, .004)
GAUGE = 1.1                  # from the middle to either cable
ZINC = dict(tint=(.86, .87, .88))


def angle(m, a, b, w=.045, t=.005, turn=0, sheet='zinc', **k):
    """An angle iron from a to b, its corner on the line. `turn` says where its two sides go."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn)); p = [(0, 0), (w, 0), (w, -t), (t, -t), (t, -w), (0, -w)]
    m.sweep(outline([(x * c - y * s, x * s + y * c) for x, y in p]), [a, b], sheet, caps=(False, False), **{**ZINC, **k})


def lattice():
    """One meter of a tower, half a meter wide at the foot. The game puts several on top of each other and narrows them."""
    m = Model('lattice'); w = .17
    for sx, sy, turn in ((1, 1, 90), (1, -1, 180), (-1, -1, 270), (-1, 1, 0)): angle(m, (sx * w, sy * w, 0), (sx * w, sy * w, 1), .05, .006, [0, 90, 180, 270][[(-1, 1), (-1, -1), (1, -1), (1, 1)].index((sx, sy))])
    z = [(0, .5), (.5, 1)]
    for k, (a, b) in enumerate(((( -1, 1), (1, 1)), ((1, 1), (1, -1)), ((1, -1), (-1, -1)), ((-1, -1), (-1, 1)))):
        a, b = np.array([*a, 0.]) * [w, w, 1], np.array([*b, 0.]) * [w, w, 1]; out = (a + b) / 2; out = out / np.linalg.norm(out) * .004
        for i, (z0, z1) in enumerate(z):
            p, q = (a, b) if (i + k) % 2 else (b, a); m.beam(p + out + [0, 0, z0 + .02], q + out + [0, 0, z1 - .02], .032, .005, 'zinc', up=out, edge=0, skip='<>', **ZINC)
    for z0 in (.15, .40, .65, .90): m.tube([(-w, -w - .006, z0), (w, -w - .006, z0)], .010, 'zinc', 5, caps=(False, False), **ZINC)  # rungs: this is also the ladder
    return m.shade(.25, 48, ground=False, dark=.25)


def base():
    """Concrete in the ground, four bolts, and the snow around it."""
    m = Model('towerfoot'); m.box(at(0, 0, -.30, ry=90), (1.0, .62, .62), 'stone', edge=.02, tint=(.85, .87, .9))
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(at(sx * .205, sy * .205, .206), (.15, .15, .014), 'zinc', edge=.002, **ZINC); m.bolt((sx * .245, sy * .245, .214), (0, 0, 1), .013)
    m.snow(deep=.15, step=.022, faces=700, hang=.35, above=.05); m.drift(.30, .85, .17, way=(.2, 1), rings=6, n=18); return m.shade(.5, 64)


def wheel(m, M, r=.15, w=.052, lining=True, spokes=5):
    """A wheel the cable runs over: a groove lined with rubber, a hub, and holes between the spokes."""
    g = .018
    m.turned(M, [(r - g - .012, -w / 2), (r, -w / 2), (r - g * .2, -w * .28), (r - g, 0), (r - g * .2, w * .28), (r, w / 2), (r - g - .012, w / 2), (r - g - .02, w * .2), (r - g - .02, -w * .2), (r - g - .012, -w / 2)], 'plastic' if lining else 'zinc', 16, tint=RUBBER if lining else (.7, .7, .7))
    m.turned(M, [(0, -w * .62), (.040, -w * .56), (.040, w * .56), (0, w * .62)], 'paint', 9, tint=GREEN, wear=.2)
    for i in range(spokes): a = i / spokes * 360; m.box(M @ at(rz=a) @ at((r - g) / 2 + .01, 0, 0), (r - g - .05, .034, .014), 'paint', edge=0, skip='<>', tint=GREEN, wear=.22)


def head():
    """What a tower carries: z = 0 is where the cable runs."""
    m = Model('towerhead'); t = dict(tint=GREEN, wear=.20)
    m.box(at(0, 0, -.36), (2.96, .12, .13), 'zinc', edge=.008, cuts=8, **ZINC)
    for s in (-1, 1): m.box(at(s * 1.484, 0, -.36), (.008, .135, .145), 'zinc', edge=.002, **ZINC)
    for y in (-.066, .066): m.box(at(0, y * 1.6, -.30), (.44, .012, .30), 'zinc', edge=.002, **ZINC); [m.bolt((x, y * 1.6 + np.sign(y) * .006, z), (0, np.sign(y), 0), .012) for x in (-.16, .16) for z in (-.20, -.41)]
    for s in (-1, 1):
        x = s * GAUGE
        m.box(at(x, 0, -.285), (.10, .20, .03), 'zinc', edge=.003, **ZINC); [m.bolt((x + a, b, -.27), (0, 0, 1), .010) for a in (-.035, .035) for b in (-.078, .078)]
        for o in (-.040, .040):  # the rocker: two plates with the wheels between them
            m.sweep(outline([(-.40, -.02), (-.34, .035), (.34, .035), (.40, -.02), (.34, -.055), (.10, -.085), (-.10, -.085), (-.34, -.055)]), [(x + o - .005, 0, -.155), (x + o + .005, 0, -.155)], 'paint', up=(0, 0, 1), **t)
        for y in (-.28, .28):
            wheel(m, at(x, y, -.15, ry=90)); m.turned(at(x, y, -.15, ry=90), [(0, -.066), (.016, -.066), (.016, .066), (0, .066)], 'zinc', 8, tint=(.6, .6, .6)); [m.bolt((x + q * .046, y, -.15), (q, 0, 0), .015) for q in (-1, 1)]
        m.turned(at(x, 0, -.20, ry=90), [(0, -.07), (.022, -.07), (.022, .07), (0, .07)], 'zinc', 10, tint=(.6, .6, .6))
        # Hooks that catch the cable if it ever jumps off, and old grease where it runs.
        for y in (-.40, .40): m.tube([(x + s * .045, y * .93, -.14), (x + s * .11, y * .95, -.13), (x + s * .15, y * .96, -.06), (x + s * .15, y * .96, .05), (x + s * .12, y * .96, .085)], .008, 'zinc', 6, **ZINC)
        m.box(at(x - s * .03, 0, -.2945 + .0005), (.18, .26, .006), 'plastic', edge=.002, tint=GREASE)
    # A little gallows above the middle: for the hook of whoever changes a wheel.
    for s in (-1, 1): m.beam((s * .15, 0, -.30), (s * .05, 0, .27), .045, .008, 'zinc', up=(0, 1, 0), edge=.001, **ZINC)
    m.box(at(0, 0, .28), (.20, .05, .035), 'zinc', edge=.004, **ZINC)
    for s in (-1, 1): m.beam((s * .12, .02, -.02), (s * .98, .02, -.29), .03, .006, 'zinc', up=(0, 1, 0), edge=.001, **ZINC)
    m.box(at(-.42, -.075, -.36, rx=90), (.26, .20, .003), 'plastic', edge=.001, tint=(.62, .55, .16))  # the number plate
    m.snow(deep=.11, step=.021, faces=1000, hang=.28, above=-9, box=(-1.56, 1.56, -.5, .5), least=.02); m.icicles((-1.45, -.06, -.428), (1.45, -.06, -.428), every=.14, long=(.02, .16), thick=.007, skip=.55)
    return m.shade(.35, 64, ground=False, dark=.15)


def platter():
    """Hangs from the cable at z = 0 and ends 3.3 m lower. A spring in the pole takes the jerk when it pulls somebody along."""
    m = Model('platter'); t = dict(tint=(.035, .038, .042), wear=.22)
    m.box(at(0, 0, .002, rz=90), (.15, .05, .062), 'zinc', edge=.010, tint=(.7, .7, .7)); m.box(at(.028, 0, -.052, rz=90), (.085, .030, .075), 'zinc', edge=.006, tint=(.62, .62, .62)); m.bolt((.027, .0, .034), (0, 0, 1), .013)
    m.turned(at(.028, 0, -.055, ry=90), [(0, -.032), (.020, -.032), (.020, .032), (0, .032)], 'zinc', 8, tint=(.55, .55, .55))
    k = np.linspace(0, 1, 7); neck = np.stack([.028 - .028 * np.sin(k * 1.57) ** 2, -.055 * np.sin(k * math.pi), -.06 - .34 * k], -1)
    m.tube(neck, .011, 'zinc', 6, caps=(False, False), tint=(.6, .6, .6))
    m.turned(at(0, 0, 0), [(.012, -.36), (.021, -.38), (.021, -1.62), (.026, -1.63), (.026, -1.68), (.013, -1.69)], 'paint', 8, **t)
    z = np.linspace(-1.70, -2.06, 12); m.turned(at(0, 0, 0), [(.022 if i % 2 else .014, v) for i, v in enumerate(z)], 'zinc', 7, smooth=10, tint=(.45, .45, .46))
    m.turned(at(0, 0, 0), [(.013, -2.06), (.024, -2.07), (.024, -2.12), (.013, -2.13), (.013, -3.20)], 'zinc', 8, tint=(.66, .66, .66))
    m.turned(at(0, 0, 0), [(.014, -3.16), (.034, -3.19), (.036, -3.235), (.145, -3.268), (.152, -3.285), (.145, -3.300), (0, -3.305)], 'plastic', 12, tint=(.020, .021, .023))
    m.turned(at(0, 0, 0), [(.036, -3.222), (.085, -3.243), (.125, -3.256), (.134, -3.268)], 'snow', 12); return m.shade(.3, 48, ground=False, dark=.3)


def bullwheel(m, M, r=1.07):
    """The big wheel the cable turns around."""
    m.turned(M, [(r - .10, -.045), (r, -.05), (r - .012, -.02), (r - .022, 0), (r - .012, .02), (r, .05), (r - .10, .045), (r - .10, -.045)], 'paint', 40, tint=GREEN, wear=.24)
    m.turned(M, [(0, -.12), (.15, -.12), (.15, -.05), (.20, -.045), (.20, .045), (.15, .05), (.15, .12), (0, .12)], 'paint', 18, tint=GREEN, wear=.20)
    for i in range(8): a = i * 45 + 11; m.box(M @ at(rz=a) @ at((r + .1) / 2, 0, 0), (r - .28, .10, .03), 'paint', edge=.006, skip='<>', tint=GREEN, wear=.22); m.box(M @ at(rz=a) @ at((r + .1) / 2, 0, .0), (r - .28, .012, .085), 'paint', edge=.002, skip='<>', tint=GREEN, wear=.22)


def portal(m, high=4.2, half=1.6):
    """Two thick posts and a beam: where a cable begins or ends."""
    t = dict(tint=GREEN, wear=.22)
    for s in (-1, 1):
        m.tube([(s * half, 0, -.5), (s * half, 0, 1.2), (s * half, 0, 2.6), (s * half, 0, high - .31)], .135, 'paint', 18, caps=(False, False), **t); m.box(at(s * half, 0, .06), (.44, .44, .025), 'paint', edge=.004, **t)
        for a in range(4): m.bolt((s * half + .17 * math.cos(a * 1.571 + .785), .17 * math.sin(a * 1.571 + .785), .072), (0, 0, 1), .018); m.box(at(s * half, 0, .0) @ at(rz=a * 90 + 45) @ at(.16, 0, .17), (.08, .012, .22), 'paint', edge=.002, **t)
        m.box(at(s * half, 0, high - .32), (.36, .36, .025), 'paint', edge=.004, **t); m.drift(.17, .8, .22, M=at(s * half, 0), way=(.2, 1), rings=6, n=18)
    # an H beam lying on them
    for z in (high - .30, high - .012): m.box(at(0, 0, z), (2 * half + .36, .30, .022), 'paint', edge=.003, cuts=6, **t)
    m.box(at(0, 0, high - .155), (2 * half + .36, .016, .27), 'paint', edge=.001, cuts=6, **t)
    for x in np.linspace(-half - .1, half + .1, 7): m.box(at(x, 0, high - .155, rz=90), (.29, .012, .27), 'paint', edge=.001, **t)


def drive():
    """The foot of the lift: a motor and its gear sit over the wheel, under a roof of tin. It faces up the line."""
    m = Model('drive'); portal(m); bullwheel(m, at(0, 0, 3.7)); t = dict(tint=GREEN, wear=.18); Z = 4.2
    m.turned(at(0, 0, 3.78), [(0, 0), (.11, 0), (.11, .22), (.16, .24), (.16, .42), (0, .42)], 'zinc', 16, tint=(.5, .5, .5))
    # a deck of grating to stand on, with a railing and a ladder
    for y in (-.86, .86): m.beam((-1.75, y, Z + .03), (1.75, y, Z + .03), .06, .08, 'zinc', cuts=3, **ZINC)
    for x in (-1.72, -.6, .6, 1.72): m.beam((x, -.86, Z + .03), (x, .86, Z + .03), .05, .06, 'zinc', **ZINC)
    for i in range(29): m.box(at(-1.70 + i * .1215, 0, Z + .085, rz=90), (1.70, .006, .03), 'zinc', edge=0, **ZINC)
    for y in (-.5, 0, .5): m.beam((-1.72, y, Z + .09), (1.72, y, Z + .09), .008, .012, 'zinc', edge=0, **ZINC)
    posts = [(-1.72, -.86), (-1.72, .86), (0, .86), (1.72, .86), (1.72, -.86), (.55, -.86)]
    for x, y in posts: m.tube([(x, y, Z), (x, y, Z + 1.08)], .019, 'zinc', 7, **ZINC)
    for z in (.56, 1.08): m.tube([(.55, -.86, Z + z), (1.72, -.86, Z + z), (1.72, .86, Z + z), (-1.72, .86, Z + z), (-1.72, -.86, Z + z)], .017, 'zinc', 7, **ZINC)
    for a, b in (((.55, -.86), (1.72, -.86)), ((1.72, -.86), (1.72, .86)), ((1.72, .86), (-1.72, .86)), ((-1.72, .86), (-1.72, -.86))): m.cap([(*a, Z + 1.08), (*b, Z + 1.08)], .017, deep=.026)
    for s in (-.2, .2): m.tube([(-.95 + s, -.94, 0), (-.95 + s, -.94, Z + 1.0), (-.95 + s, -.80, Z + 1.12)], .017, 'zinc', 7, **ZINC)
    for i in range(17): m.tube([(-1.15, -.94, .25 + i * .26), (-.75, -.94, .25 + i * .26)], .011, 'zinc', 6, caps=(False, False), **ZINC)
    # gear, motor with its ribs, brake
    m.box(at(0, .05, Z + .36), (.62, .56, .50), 'paint', edge=.03, **t); m.box(at(0, .05, Z + .63), (.50, .44, .05), 'paint', edge=.01, **t); [m.bolt((x, y + .05, Z + .655), (0, 0, 1), .016) for x in (-.2, .2) for y in (-.17, .17)]
    m.turned(at(.34, .05, Z + .40, ry=90), [(0, 0), (.17, 0), (.17, .05), (.13, .06), (.13, .14), (.20, .15), (.20, .18), (.185, .18), (.185, .70), (.16, .74), (0, .74)], 'paint', 20, tint=(.05, .075, .10), wear=.14)
    for i in range(18): a = i * 20; m.box(at(.34, .05, Z + .40, ry=90) @ at(rz=a) @ at(.20, 0, .44), (.045, .006, .50), 'paint', edge=0, skip='<', tint=(.05, .075, .10), wear=.14)
    m.box(at(.82, .05, Z + .64), (.20, .18, .10), 'paint', edge=.008, tint=(.05, .075, .10), wear=.12); m.turned(at(-.36, .05, Z + .38, ry=-90), [(0, 0), (.10, 0), (.10, .07), (.19, .08), (.19, .11), (0, .11)], 'zinc', 18, tint=(.5, .48, .46))
    for x in (-.55, .1, .8): m.box(at(x, .05, Z + .105, rz=90), (.62, .09, .03), 'paint', edge=.003, **t)
    m.box(at(.1, -.25, Z + .1015), (1.3, .5, .004), 'plastic', edge=.001, tint=GREASE); m.turned(at(-.95, .45, Z + .10), [(0, 0), (.10, 0), (.10, .26), (.095, .27), (0, .27)], 'paint', 14, tint=(.16, .025, .018), wear=.3)
    # its roof: corrugated tin on four thin posts
    for x in (-1.25, 1.35):
        for y, h in ((-.62, 1.16), (.72, 1.42)): m.tube([(x, y, Z + .05), (x, y, Z + h)], .022, 'zinc', 7, **ZINC)
    wave = lambda u: .016 * math.sin(u * 2 * math.pi / .15); G = [[(x, y, Z + 1.20 + (y + .8) * .19 + wave(x)) for x in np.linspace(-1.55, 1.65, 85)] for y in (-.84, .1, .96)]; uv = np.array([[(x, y) for x in np.linspace(0, 3.2, 85)] for y in (0, .95, 1.8)]); m.net(G, 'zinc', uv=uv, both=True, tint=(.62, .63, .64))
    for y, h in ((-.62, 1.215), (.72, 1.47)): m.beam((-1.5, y, Z + h), (1.6, y, Z + h), .05, .04, 'zinc', **ZINC)
    m.snow(deep=.30, step=.042, faces=3600, hang=.30, above=3.0, least=.03, slope=55); m.icicles((-1.5, -.85, Z + 1.18), (1.6, -.85, Z + 1.18), every=.11, long=(.05, .34)); [m.plaster([(s * 1.6, 0, .3), (s * 1.6, 0, 3.7)], .135, way=(-.3, -1, 0), deep=.024) for s in (-1, 1)]
    return m.shade(.9, 72)


def wheelend():
    """The top of the lift: the wheel hangs in a cart that a heavy block pulls tight, so the cable never sags."""
    m = Model('wheelend'); portal(m); bullwheel(m, at(0, 0, 3.7)); t = dict(tint=GREEN, wear=.2); Z = 4.2
    m.turned(at(0, 0, 3.78), [(0, 0), (.09, 0), (.09, .2), (.14, .21), (.14, .30), (0, .30)], 'zinc', 14, tint=(.5, .5, .5))
    m.box(at(0, 0, Z + .05), (.50, .40, .09), 'paint', edge=.008, **t); [m.bolt((x, y, Z + .096), (0, 0, 1), .018) for x in (-.18, .18) for y in (-.13, .13)]
    for s in (-1, 1): m.beam((s * 1.6, .16, 3.84), (s * .95, .16, 2.75 + 1.02), .07, .01, 'paint', up=(0, 1, 0), **t)
    # braces back into the ground, and the weight in its frame
    for s in (-1, 1): m.tube([(s * 1.6, .1, 3.7), (s * 1.6, 2.5, -.2)], .055, 'paint', 12, caps=(False, False), **t); m.drift(.10, .6, .14, M=at(s * 1.6, 2.38), way=(.2, 1), rings=5, n=14)
    m.beam((-1.6, 1.28, 1.86), (1.6, 1.28, 1.86), .08, .08, 'paint', cuts=4, **t); wheel(m, at(0, .40, 3.72, ry=90) @ at(0, 0, .0), r=.17, w=.06, lining=False)
    m.tube([(0, .05, 3.89), (0, .40, 3.89), (0, .55, 3.79), (0, .57, 3.70), (0, .57, 1.52)], .008, 'zinc', 6, tint=(.4, .4, .4)); m.box(at(0, .57, 1.06, ry=90), (.86, .62, .44), 'stone', edge=.025, cuts=2, tint=(.8, .82, .85)); m.tube([(0, .57 - .06, 1.49), (0, .57 - .05, 1.56), (0, .57 + .05, 1.56), (0, .57 + .06, 1.49)], .013, 'zinc', 7, tint=(.5, .5, .5))
    for x in (-.40, .40): m.tube([(x, .57, -.2), (x, .57, 2.3)], .024, 'zinc', 8, **ZINC); m.beam((x, .57, 2.28), (x * 1.0, .1, 3.86), .03, .03, 'zinc', **ZINC)
    for z in (.45, 2.28): m.beam((-.42, .57 - .03, z), (.42, .57 - .03, z), .03, .03, 'zinc', **ZINC)
    m.snow(deep=.24, step=.034, faces=2800, hang=.28, above=.35, least=.03); m.drift(.45, .9, .2, M=at(0, .57), way=(.2, 1)); m.icicles((-1.7, -.15, 3.90), (1.7, -.15, 3.90), every=.12, long=(.04, .26), thick=.009); [m.plaster([(s * 1.6, 0, .3), (s * 1.6, 0, 3.7)], .135, way=(-.35, -1, 0), deep=.024) for s in (-1, 1)]
    return m.shade(.9, 72)


def motorhouse():
    """
    The hut beside the lower wheel: sheets of tin on a frame, a window toward whoever waits for a platter, and the box with
    the red button. 3.2 m long ahead and 2.6 m wide. Its roof is 2.7 m up in the middle and falls ahead by 7 degrees: that is
    the top of the snow.
    """
    m = Model('lifthut'); L, W, deep, low = 1.6, 1.3, .26, -.95; X, Y = W + .06, L + .06; fall = math.tan(math.radians(7)); top = lambda y: 2.7 - y * fall - deep; paint = dict(tint=(.085, .105, .095), wear=.34); trim = dict(tint=(.34, .29, .25))
    # walls: tin with waves, its foot rusty, cut out around the window
    def wall(M, a, b, z0, z1):
        """Upright waves from a to b along the wall. z0 and z1 may slope: functions of the place along it."""
        n = max(2, int((b - a) / .019)); x = np.linspace(a, b, n + 1); w = .010 * np.sin(x / .076 * 2 * math.pi); u = luck(0, 3); G = [[(xx, ww, z0(xx) + (z1(xx) - z0(xx)) * k) for xx, ww in zip(x, w)] for k in (0, .45, 1)]; uv = np.array([[(xx + u, -(z0(xx) + (z1(xx) - z0(xx)) * k)) for xx in x] for k in (0, .45, 1)]); row = m.net(G, 'paint', M=M, uv=uv, **paint); way = (M[:3, :3] @ np.array([0, 1., 0])); row['N'] *= np.where((row['N'] @ way) < 0, -1, 1)[:, None]; T, P, N = row['T'], row['P'], row['N']; g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); row['T'] = np.where(((g * N[T].sum(1)).sum(1) < 0)[:, None], T[:, ::-1], T)
    flat = lambda v: lambda x: v
    R = at(X, 0, 0, rz=-90); up = lambda x: top(-x) - .05; C, w, h = -.38, 1.22, .74  # the right side: x runs back along it
    wall(R, -Y, C - w / 2, flat(low), up); wall(R, C + w / 2, Y, flat(low), up); wall(R, C - w / 2, C + w / 2, flat(low), flat(1.37)); wall(R, C - w / 2, C + w / 2, flat(1.37 + h), up)
    window(m, R @ at(C, -.02, 1.37 + h / 2), w=w, h=h, shutters=False, glow=.7)
    wall(at(-X, 0, 0, rz=90), -Y, Y, flat(low), lambda x: top(x) - .05); wall(at(0, Y, 0), -X, X, flat(low), flat(top(Y) - .05))
    B = at(0, -Y, 0, rz=180); wall(B, -X, -.52, flat(low), flat(top(-Y) - .05)); wall(B, .46, X, flat(low), flat(top(-Y) - .05)); wall(B, -.52, .46, flat(1.98), flat(top(-Y) - .05)); wall(B, -.52, .46, flat(low), flat(.02)); door(m, B @ at(-.03, -.02, .04), w=.80, h=1.84)
    for x in (-X, X):
        for y in (-Y, Y): m.box(at(x, y, (top(y) + low) / 2, ry=90), (top(y) - low, .11, .11), 'wood', edge=.008, cuts=3, **trim)
    # the box with the buttons, a lamp over it, and the pipe its cables go into
    P = R @ at(.72, .07, 1.28); m.box(P, (.34, .14, .46), 'paint', edge=.012, tint=(.20, .205, .20), wear=.18); m.tile(P @ at(0, .0715, .03, rz=180), .25, .25, 'panel'); m.tile(P @ at(0, .0715, -.165, rz=180), .25, .06, 'stripes'); m.box(P @ at(0, .03, .25, rx=10), (.40, .24, .012), 'zinc', edge=.003, **ZINC)
    m.tube([(P @ [0, -.02, -.22, 1])[:3], (P @ [0, -.02, -1.5, 1])[:3]], .020, 'zinc', 7, **ZINC); m.turned(P @ at(0, .0, .46), [(0, .05), (.07, .03), (.075, 0), (.0, .0)], 'paint', 10, tint=GREEN, wear=.3)
    # sheets of tin over rafters, a stove pipe, and snow to land on
    a, b = -Y - .22, Y + .26; A = X + .20
    for x in np.linspace(-X, X, 4): m.beam((x, a + .04, top(a + .04) - .07), (x, b - .04, top(b - .04) - .07), .06, .10, 'wood', cuts=2, **trim)
    for s, n in ((0, (0, fall, 1)), (-.03, (0, -fall, -1))): m.add([(-A, a, top(a) + s), (A, a, top(a) + s), (A, b, top(b) + s), (-A, b, top(b) + s)], [n] * 4, [(0, 0), (2 * A, 0), (2 * A, b - a), (0, b - a)], [(0, 1, 2), (0, 2, 3)], 'tin', tint=(.7, .7, .7))
    for s in (-1, 1): m.beam((s * A, a, top(a) - .03), (s * A, b, top(b) - .03), .025, .11, 'wood', cuts=3, **trim)
    for y in (a, b): m.box(at(0, y, top(y) - .03), (2 * A, .025, .11), 'wood', cuts=3, **trim)
    sn = m.snow(deep=deep + .05, step=.045, faces=1500, above=2.0, hang=.28, lump=.08, least=.04); Q = sn['P']; c = 2.7 - Q[:, 1] * fall + .02; i = (np.abs(Q[:, 0]) < W + .03) & (np.abs(Q[:, 1]) < L + .03) & (Q[:, 2] > top(Q[:, 1]) + .12); Q[i, 2] = np.maximum(Q[i, 2], c[i])
    m.turned(at(-.8, -1.0, 0), [(.055, 2.4), (.055, 3.5), (.047, 3.5), (.047, 3.3)], 'paint', 11, tint=(.022, .020, .020), wear=.45); m.turned(at(-.8, -1.0, 0), [(0, 3.66), (.11, 3.58), (0, 3.60)], 'paint', 11, tint=(.022, .020, .020), wear=.5)
    m.icicles((-A, b, top(b) - .07), (A, b, top(b) - .07), every=.14, long=(.05, .36), thick=.011, skip=.4); return m.shade(1, 72, low=-.1)


if __name__ == '__main__':
    which = sys.argv[3].split(',') if len(sys.argv) > 3 else None; begin(5); make = dict(lattice=lattice, towerfoot=base, towerhead=head, platter=platter, drive=drive, wheelend=wheelend, lifthut=motorhouse); done = {}
    for n, f in make.items():
        if which is None or n in which: seed(40 + len(n)); done[n] = f()
    if which is None: write('things_lift', list(done.values()), sys.argv[1])
    for n, m in done.items(): print(n, m.count)
    if len(sys.argv) > 2 and sys.argv[2] != '-':
        show = {'towerhead': [(done.get('towerhead'), at(0, 0, 2.2)), (done.get('lattice'), at(0, 0, .8)), (done.get('lattice'), at(0, 0, -.2)), (done.get('platter'), at(-1.1, -.2, 2.2))], 'drive': [(done.get('drive'), None)], 'wheelend': [(done.get('wheelend'), None)], 'lifthut': [(done.get('lifthut'), None)]}
        k = (which or ['towerhead'])[0]; cam = {'towerhead': (1.5, -2.3, 2.75), 'drive': (4.6, -6.2, 3.4), 'wheelend': (4.4, 5.2, 2.6), 'lifthut': (5.0, 3.0, 1.9)}[k]; to = {'towerhead': (0, 0, 1.95), 'drive': (0, 0, 2.9), 'wheelend': (0, .3, 2.3), 'lifthut': (0, 0, 1.45)}[k]
        preview([x for x in show[k] if x[0] is not None], sys.argv[2], cam=cam, to=to, lens=55, size=(840, 600), samples=14, sun=(200, 12))
