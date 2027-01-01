# What stands around in Salt Lick Park: floodlights, the judges' box, Wen Adler's shed with its salt, rakes and scraper,
# signs, bamboo, fences, and a loudspeaker. Where they stand comes from the simulation.
#
#   python art/things_park.py <folder for the game> [picture to look at] [which one]

import sys
from things_kit import *
from things_hut import window, door, TRIM, OLD, IRON, WARM

ZINC = dict(tint=(.84, .85, .87))
DARK = (.022, .024, .028)
PAINTED = (.060, .075, .072)
WOOD = lambda a=1: np.array([.62, .55, .48]) * luck(.75, 1.2) * a


def mast():
    """Thirteen meters of steel, eight-sided and thinner at the top. Near the ground there is a small door for the cables."""
    m = Model('mast'); H = 13
    m.tube([(0, 0, z) for z in (-.5, 1, 3, 5, 7, 9, 11, H - .1)], 1, 'zinc', 8, scale=[.165, .160, .148, .136, .124, .112, .100, .088], caps=(False, True), tint=(.80, .81, .83))
    for z in (4.6, 8.9): m.turned(at(0, 0, z), [(.145 - .007 * (z - 4.6), -.05), (.152 - .007 * (z - 4.6), -.045), (.152 - .007 * (z - 4.6), .045), (.14 - .007 * (z - 4.6), .05)], 'zinc', 8, tint=(.7, .71, .73))
    m.box(at(0, 0, .035), (.46, .46, .03), 'zinc', edge=.004, **ZINC); [m.bolt((.18 * sx, .18 * sy, .05), (0, 0, 1), .018) for sx in (-1, 1) for sy in (-1, 1)]; [m.box(at(rz=a * 90 + 45) @ at(.185, 0, .12), (.10, .012, .17), 'zinc', edge=.002, **ZINC) for a in range(4)]
    m.box(at(0, -.160, 1.05, rx=0), (.13, .02, .42), 'paint', edge=.004, tint=(.16, .17, .18), wear=.22); m.box(at(.15, -.05, 1.62, rz=90), (.20, .15, .26), 'paint', edge=.01, tint=(.16, .17, .18), wear=.2); m.tube([(.15, -.05, 1.75), (.15, -.04, 2.3), (.145, 0, 5)], .014, 'plastic', 6, tint=DARK)
    for i in range(14): z = 3.0 + i * .62; r = .158 - .0064 * z; m.tube([(-r, 0, z), (-r - .17, 0, z), (-r - .175, 0, z + .025)], .010, 'zinc', 5, **ZINC)
    m.plaster([(0, 0, .25), (0, 0, 7), (0, 0, 12.6)], [.160, .124, .09], way=(-.3, -1, 0), deep=.020, rows=44, cols=5, hold=-.25); m.drift(.2, .95, .22, way=(.2, 1), rings=6, n=18); return m.shade(.6, 64)


def lamps():
    """The head of a mast: two rows of lamps on a beam. z = 0 is the top of the mast, and they look ahead and down."""
    m = Model('lamps'); t = dict(tint=(.12, .125, .135), wear=.16)
    m.turned(at(0, 0, -.12), [(.11, -.14), (.11, .14), (.07, .16)], 'zinc', 10, **ZINC)
    for z in (-.02, -.68): m.box(at(0, .09, z), (2.6, .08, .08), 'zinc', edge=.005, cuts=4, **ZINC); m.box(at(0, .045, z), (.26, .03, .20), 'zinc', edge=.003, **ZINC)
    m.beam((-.9, .09, -.03), (0, .09, -.66), .04, .01, 'zinc', up=(0, 1, 0), edge=0, **ZINC); m.beam((.9, .09, -.03), (0, .09, -.66), .04, .01, 'zinc', up=(0, 1, 0), edge=0, **ZINC)
    for z, xs in ((-.02, (-1.0, 0, 1.0)), (-.68, (-.62, .62))):
        for x in xs:
            M = at(x, .30, z - .05, rx=-27 + luck(-3, 3), rz=luck(-4, 4) - x * 7)
            for s in (-1, 1): m.beam((x + s * .235, .09, z), (M @ [s * .235, .0, .0, 1])[:3], .035, .008, 'zinc', edge=0, **ZINC); m.bolt((M @ [s * .24, .0, .0, 1])[:3], M[:3, 0] * s, .014)
            # a housing that narrows to the back, with ribs that keep it cool, and glass in front
            b, f = .11, .17; P = [(-.16, -b, -.11), (.16, -b, -.11), (.16, -b, .11), (-.16, -b, .11), (-.22, f - .06, -.17), (.22, f - .06, -.17), (.22, f - .06, .17), (-.22, f - .06, .17)]
            for q, n in (((0, 1, 2, 3), (0, -1, 0)), ((0, 1, 5, 4), (0, -.3, -1)), ((3, 2, 6, 7), (0, -.3, 1)), ((0, 3, 7, 4), (-1, -.3, 0)), ((1, 2, 6, 5), (1, -.3, 0))): v = [P[i] for i in q]; m.add(v, [n] * 4, [(a[0] + a[1], a[2] + a[1]) for a in v], [(0, 1, 2), (0, 2, 3)], 'paint', M=M, **t)
            for i in range(7): m.box(M @ at(-.135 + i * .045, -.155, 0, ry=90), (.20, .09, .006), 'paint', edge=0, **t)
            for s in (-1, 1): m.box(M @ at(0, f - .045, s * .18), (.47, .05, .025), 'paint', edge=.004, **t); m.box(M @ at(s * .225, f - .045, 0, ry=90), (.34, .05, .025), 'paint', edge=.004, **t)
            m.tile(M @ at(0, f - .055, 0, rz=180), .435, .335, 'lamp', tint=(1, .40, .12), glow=.17); m.box(M @ at(0, f + .035, .200, rx=8), (.50, .17, .008), 'paint', edge=.002, **t)
    m.tube([(.09, .0, -.3), (.3, .05, -.5), (.62, .09, -.60), (1.0, .09, -.10)], .012, 'plastic', 5, tint=DARK, caps=(False, False))
    m.snow(deep=.10, step=.024, faces=1500, above=-9, hang=.3, least=.02); m.icicles((-1.28, .09, -.06), (1.28, .09, -.06), every=.16, long=(.02, .13), thick=.006, skip=.55); return m.shade(.4, 64, ground=False, dark=.15)


def sign():
    """Two posts and three planks. The words are written on them by the game, 11 cm behind the front of the posts... y = 0 is the board's front."""
    m = Model('sign'); Z0, HI, WI = 1.25, .52, 1.9
    for s in (-1, 1):
        k = luck(-1, 1); m.tube([(s * .72, -.085, -.6), (s * .72 + k * .006, -.085, .6), (s * .72 - k * .004, -.085, 1.4), (s * .72, -.085, Z0 + HI + .13)], .052, 'bark' if s > 0 else 'wood', 10, tint=(.95, .9, .86) if s > 0 else (.66, .6, .54), cut=.012, scale=[1.08, 1.04, 1, .96])
        for z in (Z0 + .12, Z0 + HI - .12): m.bolt((s * .72, .002, z), (0, 1, 0), .014, tint=(.42, .36, .32)); m.bolt((s * .72, -.145, z), (0, -1, 0), .012, tint=(.42, .36, .32))
    for side in (1, -1):  # a board on either side: whoever comes up the hill wants to read it too
        y = -.018 if side > 0 else -.085 * 2 + .018
        for i in range(3): h = HI / 3; m.box(at(luck(-.008, .008), y, Z0 + h * (i + .5), ry=luck(-.25, .25)), (WI + luck(-.03, .03), .034, h - .006), 'wood', edge=.007, cuts=4, tint=np.array([.80, .69, .56]) * luck(.86, 1.08))
    m.snow(deep=.13, step=.024, faces=900, above=1.2, hang=.35, least=.02)
    for s in (-1, 1): m.drift(.06, .42, .10, M=at(s * .72, -.085), way=(.2, 1), rings=4, n=12)
    m.icicles((-.9, .0, Z0 + .012), (.9, .0, Z0 + .012), every=.17, long=(.02, .10), thick=.006, skip=.6); return m.shade(.5, 72)


def bamboo():
    """A cane with a knot every hand and a half, a strip of cloth tied to it. The game stretches it."""
    m = Model('bamboo'); z = [-.4]; r = [.0165]
    for i in range(12): a = i * .19; z += [a + .01, a + .022, a + .034]; r += [.0158 - .0005 * i, .0185 - .0005 * i, .0155 - .0005 * i]
    z += [2.2]; r += [.0095]; k = np.array(z); m.tube(np.stack([.018 * np.sin(k * 1.1), .012 * np.sin(k * 1.7 + 1), k], -1), 1, 'wood', 7, scale=np.array(r) * 1.25, tint=(1, .84, .52)); m.drift(.02, .26, .05, way=(.2, 1), rings=3, n=10); return m.shade(.3, 48)


def speaker():
    """A horn on its bracket: for the music, and for Wen when somebody takes the wrong line. It hangs on whatever stands there."""
    m = Model('speaker'); t = dict(tint=(.30, .31, .31), wear=.15)
    for s in (-1, 1):
        M = at(s * .20, .12, 0, rz=-s * 32, rx=-8); H = M @ at(rx=-90)
        m.turned(H, [(.045, -.02), (.05, .05), (.062, .12), (.10, .20), (.165, .265), (.215, .29), (.22, .30), (.212, .30), (.16, .272), (.09, .205), (.05, .13), (.0, .10)], 'paint', 18, **t); m.turned(H, [(0, -.17), (.065, -.17), (.075, -.15), (.075, -.04), (.05, -.02)], 'paint', 14, tint=(.10, .105, .11), wear=.15); m.disc(H @ at(0, 0, .16), .066, 'speaker', 12)
        m.beam((0, 0, 0), (M @ [0, -.02, 0, 1])[:3], .03, .008, 'zinc', edge=0, **ZINC)
    m.box(at(0, -.02, 0, ry=90), (.30, .07, .08), 'zinc', edge=.004, **ZINC); m.snow(deep=.05, step=.02, faces=500, above=-9, least=.012); return m.shade(.3, 48, ground=False, dark=.2)


def stake():
    """A gray post of a fence, with a cap of snow."""
    m = Model('stake'); m.tube([(0, 0, -.5), (.01, 0, .5), (0, 0, 1.2)], .055, 'wood', 9, tint=(.72, .67, .61), cut=.015, scale=[1.06, 1, .93]); m.snow(deep=.08, step=.018, faces=260, above=.5, hang=.35, least=.02); m.drift(.06, .45, .10, way=(.2, 1), rings=4, n=12); m.plaster([(0, 0, .05), (0, 0, 1.15)], .055, way=(-.3, -1, 0), deep=.016, rows=10, cols=4); return m.shade(.4, 64)


def slats():
    """Two meters of snow fence: gray laths held by twisted wire, here and there one is gone."""
    m = Model('slats')
    for i in range(18):
        if luck() < .07: continue
        x = -.95 + i * .1115; m.box(at(x, 0, .62, ry=90 + luck(-2.5, 2.5)), (1.25 + luck(-.04, .04), .012, .042), 'wood', edge=0, skip='<', tint=(.70, .62, .55) * np.array(luck(.75, 1.2)))
    for z in (.18, .58, 1.02):
        for o in (-1, 1): k = np.linspace(-1, 1, 19); m.tube(np.stack([k, o * .010 * np.cos(k * 28), z + .008 * np.sin(k * 28 + o)], -1), .0022, 'zinc', 3, caps=(False, False), tint=(.5, .47, .45))
    m.tube([(-1, .03, -.4), (-1, .03, 1.42)], .038, 'wood', 7, tint=(.6, .55, .5)); m.snow(deep=.05, step=.016, faces=200, above=1.0, least=.015); return m.shade(.4, 64)


def judges():
    """A box on a frame of beams beside the lip: planks below, an open front with a counter above, and a roof. 5 m long ahead, 3.4 m wide, its flat roof 4.4 m up is a place to land on."""
    m = Model('judges'); L, W, H = 2.5, 1.7, 4.4; X, Y = W + .07, L + .07; deep = .24; roof = H - deep; low = -1.35; F = 2.35  # the floor upstairs
    for x in (-X, X):
        for y in (-Y, 0, Y): m.box(at(x * .998, y * .998, (roof + low) / 2 - .05, ry=90), (roof - low - .1, .17, .17), 'wood', edge=.012, cuts=5, tint=(.50, .44, .39))
    # four sides: [where it looks, half its length]
    for turn, half, front in ((90, Y, True), (-90, Y, False), (0, X, False), (180, X, False)):
        M = at(rz=turn) @ at(0, X if abs(turn) == 90 else Y, 0) if False else None
    sides = [(at(-X, 0, 0, rz=90), Y, True), (at(X, 0, 0, rz=-90), Y, False), (at(0, Y, 0), X, True), (at(0, -Y, 0, rz=180), X, True)]
    for M, half, open_ in sides:
        rows = 19; h = (F + .95 - low) / rows
        for i in range(rows):
            z = low + (i + .5) * h; x = -half
            while x < half - .05: e = half if half - x < luck(2.2, 3.3) else x + luck(1.3, 2.1); m.board(M @ at((x + e) / 2, -.018, z, rx=1.6), e - x - .003, h + .012, .026, max(1, int((e - x) / 1.1)), tint=WOOD(.86), ends=''); x = e
        m.box(M @ at(0, .035, F - .10), (2 * half + .10, .05, .17), 'wood', edge=.006, cuts=4, tint=WOOD(.7)); z0, z1 = F + .95, roof - .24
        if open_:  # the opening: dark inside, a counter in front, posts between
            m.add([(-half, -.045, z0), (half, -.045, z0), (half, -.045, z1), (-half, -.045, z1)], [(0, 1, 0)] * 4, [(.52, .39), (.54, .39), (.54, .40), (.52, .40)], [(0, 1, 2), (0, 2, 3)], 'bits', M=M, meters=False, tint=(1.0, .9, .8))
            m.box(M @ at(0, .11, z0 + .02), (2 * half + .12, .30, .045), 'wood', edge=.008, cuts=5, tint=(.74, .64, .53))
            for x in np.linspace(-half, half, 5 if half > 2 else 4)[1:-1]: m.box(M @ at(x, .0, (z0 + z1) / 2, ry=90), (z1 - z0, .10, .09), 'wood', edge=.006, tint=WOOD(.8), skip='<>')
            for x in np.linspace(-half, half, 5 if half > 2 else 4)[1:-1]: m.beam((M @ [x, .03, F + .5, 1])[:3], (M @ [x, .22, z0, 1])[:3], .05, .05, 'wood', tint=WOOD(.8))
        else:
            for i in range(4): z = z0 + (i + .5) * (z1 - z0) / 4; m.board(M @ at(0, -.018, z, rx=1.6), 2 * half, (z1 - z0) / 4 + .012, .026, 3, tint=WOOD(.86), ends='')
        m.box(M @ at(0, .02, roof - .15), (2 * half + .16, .09, .20), 'wood', edge=.008, cuts=4, tint=WOOD(.7))
    # numbers lie ready on the counter: round boards on sticks, and a thermos
    for y in (-1.2, -.3, .75): a = luck(-20, 20); m.turned(at(-X - .13, y, F + 1.00, rx=luck(-4, 4), rz=a), [(0, -.01), (.15, -.01), (.15, .01), (0, .01)], 'plastic', 18, tint=(.75, .74, .70)); m.box(at(-X - .13, y, F + 1.0, rz=a) @ at(.24, 0, 0), (.22, .035, .018), 'wood', tint=(.8, .65, .45))
    m.turned(at(-X - .10, 1.6, F + .995), [(0, 0), (.045, 0), (.045, .23), (.035, .25), (.035, .30), (0, .30)], 'paint', 12, tint=(.03, .07, .06), wear=.2)
    # stairs up the back, and a loudspeaker above
    for s in (0, 1): m.beam((X + .18 + s * .62, -Y + .1, low + .1), (X + .18 + s * .62, Y - 1.3, F), .05, .20, 'wood', cuts=4, tint=WOOD(.8))
    for i in range(14): k = (i + .6) / 14; m.box(at(X + .49, -Y + .1 + (2 * Y - 1.4) * k, low + .16 + (F - low) * k), (.62, .24, .035), 'wood', tint=WOOD())
    m.beam((X + .84, -Y + .3, low + 1.25), (X + .84, Y - 1.3, F + .95), .05, .08, 'wood', cuts=3, tint=WOOD()); [m.beam((X + .84, y, low + .1 + (F - low) * (y + Y - .1) / (2 * Y - 1.4)), (X + .84, y, low + 1.0 + (F - low) * (y + Y - .1) / (2 * Y - 1.4)), .06, .06, 'wood', up=(0, 1, 0), tint=WOOD(.8)) for y in (-Y + .35, -.5, Y - 1.35)]
    door(m, at(X - .01, Y - .72, F + .02, rz=-90), w=.76, h=1.42)
    # the roof, tarred boards, and the snow you can land on
    m.box(at(0, 0, roof - .03, rz=90), (2 * Y + .62, 2 * X + .62, .06), 'wood', edge=.006, cuts=4, tint=(.35, .31, .28)); q = Y + .32; p = X + .32
    for s in (-1, 1): m.box(at(s * p, 0, roof - .06, rz=90), (2 * q + .03, .03, .15), 'wood', edge=.005, cuts=4, tint=WOOD(.6)); m.box(at(0, s * q, roof - .06), (2 * p + .03, .03, .15), 'wood', edge=.005, cuts=3, tint=WOOD(.6))
    sn = m.snow(deep=deep + .03, step=.06, faces=2400, above=roof - .1, hang=.3, lump=.07, least=.04, slope=40); P = sn['P']; i = (np.abs(P[:, 0]) < W + .05) & (np.abs(P[:, 1]) < L + .05) & (P[:, 2] > H - .15); P[i, 2] = np.maximum(P[i, 2], H + .02)
    m.snow(deep=.10, step=.05, faces=900, above=-1.2, hang=.3, keep=lambda x, y, z: z < roof - .2, least=.02)
    for a, b in (((-p, -q), (-p, q)), ((-p, q), (p, q)), ((p, q), (p, -q))): m.icicles((*a, roof - .13), (*b, roof - .13), every=.19, long=(.05, .42), thick=.011, skip=.45)
    M = at(-X - .02, Y + .02, roof - .45, rz=45); m.put(speaker(), M); return m.shade(1.1, 80, low=-.3)


def shed():
    """Wen Adler's shed: 7 m long ahead, 5 m wide, its eaves 2.8 m up, the roof rises by 30 degrees. Boards, tin under the snow, a wide door that stands open a little."""
    m = Model('shed'); L, W, E, P = 3.5, 2.5, 2.8, math.tan(math.radians(30)); deep = .34; roof = lambda x: E + P * (W - abs(x)) - deep; X, Y = W + .09, L + .09; low = -1.0; top = roof(X) - .10
    for x in (-X, X):
        for y in (-Y, Y): m.box(at(x, y, (top + low) / 2, ry=90), (top - low, .16, .16), 'wood', edge=.01, cuts=4, tint=(.42, .37, .33))
    def upright(M, half, z0, z1, skip=lambda x: False):
        n = int(2 * half / .17)
        for i in range(n):
            x0 = -half + 2 * half * i / n; x1 = x0 + 2 * half / n
            if skip((x0 + x1) / 2): continue
            h0, h1 = z1(x0), z1(x1); b = z0 + luck(-.05, .05); t = WOOD(.72); u = luck(0, 5); out = luck(-.004, .010); m.add([(x0 + .004, out, b), (x1 - .004, out, b), (x1 - .004, out, (b + h1) / 2), (x0 + .004, out, (b + h0) / 2), (x1 - .004, out, h1), (x0 + .004, out, h0)], [(0, 1, 0)] * 6, [(u, x0), (u, x1), (u + (h1 - b) / 2, x1), (u + (h0 - b) / 2, x0), (u + h1 - b, x1), (u + h0 - b, x0)], [(0, 1, 2), (0, 2, 3), (3, 2, 4), (3, 4, 5)], 'wood', M=M, tint=t)
            if i % 1 == 0: m.box(M @ at(x0, .016, (b + min(h0, h1)) / 2, ry=90), (min(h0, h1) - b, .026, .04), 'wood', edge=.004, cuts=2, tint=t * .85, skip='<>')
    for s in (-1, 1): upright(at(s * X, 0, 0, rz=-90 * s), Y, low, lambda x: top)
    upright(at(0, -Y, 0, rz=180), X, low, lambda x: roof(x) - .1); upright(at(0, Y, 0), X, low, lambda x: roof(x) - .1, skip=lambda x: -1.45 < x < 1.45 and False)
    # the wide door in front slides on a rail and stands open by a hand
    G = at(0, Y + .06, 0); m.add([(-1.25, -.045, -.1), (1.25, -.045, -.1), (1.25, -.045, 2.2), (-1.25, -.045, 2.2)], [(0, 1, 0)] * 4, [(.52, .39), (.54, .39), (.54, .40), (.52, .40)], [(0, 1, 2), (0, 2, 3)], 'bits', M=G, meters=False)
    for i in range(14): m.board(G @ at(-1.05 + i * .172, -.01, 1.13, ry=90), 2.36, .168, .034, 3, tint=np.array([.44, .33, .25]) * luck(.8, 1.15))
    for z in (.25, 1.15, 2.05): m.board(G @ at(.07, .024, z), 2.40, .15, .028, 3, tint=(.38, .29, .22))
    m.beam((G @ [-1.08, .05, .28, 1])[:3], (G @ [1.22, .05, 2.02, 1])[:3], .14, .024, 'wood', up=(0, 1, 0), cuts=3, tint=(.38, .29, .22)); m.box(G @ at(.3, .05, 2.42), (3.9, .05, .07), 'slide', edge=.004, cuts=3, tint=(.02, .02, .02), wear=.5); [m.turned(G @ at(x, .05, 2.40, rx=90), [(0, -.03), (.055, -.03), (.055, .03), (0, .03)], 'paint', 10, tint=DARK, wear=.4) for x in (-.8, .95)]
    window(m, at(-X, -1.1, 1.35, rz=90), w=.8, h=.55, shutters=False, glow=.55); window(m, at(-X, 1.3, 1.35, rz=90), w=.8, h=.55, shutters=False, glow=.55)
    # rafters, tin with waves, and snow
    A, B = X + .42, Y + .48
    for s in (-1, 1):
        for i in range(8): y = -B + .2 + i * (2 * B - .4) / 7; m.beam((s * (X - .2), y, roof(X - .2) - .09), (s * (A - .03), y, roof(A - .03) - .09), .07, .11, 'wood', tint=(.4, .35, .31))
        n = 120; ys = np.linspace(-B, B, n + 1); w = .017 * np.sin(ys / .152 * 2 * math.pi); G2 = [[(s * x, y, roof(x) + ww - .02) for y, ww in zip(ys, w)] for x in (A - .32, A)]; uv = np.array([[(y, x) for y in ys] for x in (0, .36)]); m.net(G2, 'zinc', uv=uv, both=True, tint=(.60, .56, .54))
        q = [(0, -B, roof(0)), (s * (A - .3), -B, roof(A - .3)), (s * (A - .3), B, roof(A - .3)), (0, B, roof(0))]; m.add(q, [(s * P, 0, 1)] * 4, [(0, 0), (3, 0), (3, 8), (0, 8)], [(0, 1, 2), (0, 2, 3)], 'tin', tint=(.7, .7, .7)); q2 = [(a, b, c - .05) for a, b, c in q]; m.add(q2, [(-s * P, 0, -1)] * 4, [(0, 0), (3, 0), (3, 8), (0, 8)], [(0, 1, 2), (0, 2, 3)], 'boards', tint=(.45, .4, .36))
        for y in (-1, 1): m.beam((0, y * B, roof(0) - .07), (s * A, y * B, roof(A) - .07), .03, .16, 'wood', edge=.005, cuts=3, tint=WOOD(.62))
    sn = m.snow(deep=deep + .10, step=.07, faces=3600, above=1.6, hang=.26, lump=.09, slope=55, least=.04); Q = sn['P']; c = E + P * W - P * (np.sqrt(Q[:, 0] ** 2 + .0225) - .15) + .035; i = (np.abs(Q[:, 0]) < W + .06) & (np.abs(Q[:, 1]) < L + .06) & (Q[:, 2] > E - .15); Q[i, 2] = np.maximum(Q[i, 2], c[i])
    for s in (-1, 1): m.icicles((s * (A + .01), -B + .1, roof(A) - .02), (s * (A + .01), B - .1, roof(A) - .02), every=.17, long=(.05, .45), thick=.012, skip=.4)
    return m.shade(1.1, 72, low=-.1)


def sacks():
    """Salt for the lip: sacks of woven plastic on a pallet, some of them opened."""
    m = Model('sacks')
    for y in (-.36, 0, .36): m.box(at(0, y, .05), (1.2, .10, .09), 'wood', tint=(.62, .52, .42))
    for i in range(7): m.box(at(-.54 + i * .18, 0, .108, rz=90), (.82, .11, .022), 'wood', tint=np.array([.68, .57, .46]) * luck(.85, 1.1))
    def sack(x, y, z, rz, full=1.):
        """A full one: round along its sides, pinched at both ends where it is sewn shut, with one wide band printed across."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=6, use_grid_fill=True); o = Vector((luck(0, 99), luck(0, 99), 3))
        for v in bm.verts:
            c = v.co * 2; ends, sides = max(0, 1 - abs(c.x) ** 5) ** .5, max(0, 1 - abs(c.y) ** 4 * .96) ** .5
            v.co = Vector((c.x * (.345 - .018 * abs(c.y) ** 3), c.y * (.205 + .020 * ends), c.z * (.010 + .072 * full * ends * sides)))
            v.co += Vector((0, 0, .016 * ends * mnoise.noise(c * 1.7 + o))) + Vector((.008, .012, .006)) * mnoise.noise(c * 4.5 + o)
        row = m.solid(bm, 'weave', M=at(x, y, z, rz=rz), tint=np.array([.82, .81, .76]) * luck(.88, 1.04))
        way = np.array([math.cos(math.radians(rz)), math.sin(math.radians(rz)), 0]); m.repaint(row, lambda c: np.abs((c - [x, y, z]) @ way + .20) < .05, (.10, .20, .36))
    three, turned = [(-.40, 0, 90), (0, 0, 90), (.40, 0, 90)], [(-.235, -.205, 0), (-.235, .205, 0), (.375, 0, 90)]  # every layer holds the one below
    for j, layer in enumerate((three, turned, three, [(-x, y, r) for x, y, r in turned][:2])):
        for x, y, r in layer: sack(x + luck(-.015, .015), y + luck(-.02, .02), .195 + j * .140, r + luck(-4, 4) + 180 * (luck() < .5))
    m.snow(deep=.075, step=.026, faces=1000, above=.3, hang=.15, least=.015); m.drift(.02, 1.25, .13, way=(.2, 1), rings=6, n=20); return m.shade(.5, 72)


def tools():
    """Two rakes, a wide scraper and a shovel lean on the wall at y = 0, a bucket stands beside them."""
    m = Model('tools')
    def handle(x, y, lean, tilt, long): M = at(x, y, -.05, rx=lean, ry=tilt); m.tube([(M @ [0, 0, z, 1])[:3] for z in (0, long / 2, long)], .0165, 'wood', 8, tint=np.array([.92, .74, .52]) * luck(.8, 1.1)); return M
    for x, t in ((-.75, 2), (-.28, -3)):  # rakes stand on their handles, teeth up
        M = handle(x, .42, 11, t, 1.95); m.box(M @ at(0, 0, 1.97), (.72, .035, .05), 'wood' if x > -.5 else 'zinc', edge=.005, tint=(.8, .66, .48) if x > -.5 else (.7, .7, .72)); [m.box(M @ at(-.33 + i * .0508, .055, 1.965, rz=90), (.10, .012, .012), 'zinc', edge=0, tint=(.55, .55, .56)) for i in range(14)]; [m.beam((M @ [s * .24, 0, 1.96, 1])[:3], (M @ [0, 0, 1.62, 1])[:3], .012, .012, 'zinc', edge=0, **ZINC) for s in (-1, 1)]
    M = handle(.42, .46, 12, 1.5, 1.75); m.box(M @ at(0, .0, 1.80), (1.20, .022, .15), 'zinc', edge=.003, cuts=4, tint=(.74, .75, .77)); [m.beam((M @ [s * .38, 0, 1.78, 1])[:3], (M @ [0, 0, 1.35, 1])[:3], .03, .012, 'wood', tint=(.8, .65, .46)) for s in (-1, 1)]
    M = handle(1.05, .36, 10, -2, 1.30); G = [[(x, -.04 * math.cos(x * 8) + .03, 1.28 + v * .34) for x in np.linspace(-.16, .16, 7)] for v in np.linspace(0, 1, 4)]; m.net(G, 'paint', M=M, both=True, tint=(.05, .055, .06), wear=.3)
    m.turned(at(1.45, .26, 0), [(0, .012), (.115, .012), (.15, .29), (.157, .295), (.145, .29), (.112, .03), (0, .03)], 'zinc', 16, tint=(.7, .7, .72)); m.turned(at(1.45, .26, 0), [(0, .24), (.08, .235), (.139, .20)], 'snow', 12); a = np.linspace(0, math.pi, 9); m.tube([(1.45 + .15 * math.cos(t), .26 + .16 * math.sin(t), .285 - .02 * math.sin(t)) for t in a], .004, 'zinc', 4)
    m.drift(.02, .9, .10, M=at(-.45, .40), way=(0, 1), rings=5, n=16); m.drift(.02, .8, .11, M=at(.75, .42), way=(0, 1), rings=5, n=16); return m.shade(.5, 64)


def rolls():
    """What is left over from building the park, leaning on the wall at y = 0: a roll of orange net, a roll of laths, a bundle of canes."""
    m = Model('rolls')
    def spiral(x, y, r0, r1, turns, z0, z1, n=18, **look):
        k = np.linspace(0, 1, int(turns * n) + 1); a = k * turns * 2 * math.pi; r = r0 + (r1 - r0) * k; G = np.array([[(x + rr * math.cos(t), y + rr * math.sin(t), z + .012 * math.sin(t * 3 + z)) for rr, t in zip(r, a)] for z in (z0, z1)]); return G, k, a, r
    G, k, a, r = spiral(-.95, .34, .07, .20, 4.2, .02, 1.02); long = np.cumsum(r) * 2 * math.pi / 18; u0, v0, u1, v1 = bit('net', 3)
    for part in range(5):  # the picture of the net is a fifth of a meter high
        z = (.02 + part / 5, .02 + (part + 1) / 5); H = np.array([np.concatenate([G[0][:, :2], np.full((len(k), 1), zz)], 1) for zz in z]); m.net(H, 'bits', uv=np.array([[(l / .85, v) for l in long] for v in (v1, v0)]), both=True, tint=(1, .215, .030)); [q.__setitem__('UV', q['UV'] * SIZE['bits']) for q in m.rows[-2:]]
    for z in (.30, .78): m.turned(at(-.95, .34, z), [(.204, -.012), (.212, 0), (.204, .012)], 'bits', 16, tint=(.9, .9, .9)); ropy(m.rows[-1])
    G, k, a, r = spiral(-.42, .36, .12, .25, 2.6, 0, 1, n=15)
    for x, y, t in zip(G[0][:, 0], G[0][:, 1], a): m.box(at(x, y, .62 + luck(-.02, .02), rz=math.degrees(t) + 90) @ at(ry=90 + luck(-2, 2)), (1.24, .012, .042), 'wood', edge=0, skip='<', tint=(.70, .62, .55) * np.array(luck(.7, 1.15)))
    for z in (.2, .62, 1.02): m.tube(np.stack([-.42 + (r + .008) * np.cos(a), .36 + (r + .008) * np.sin(a), a * 0 + z], -1), .003, 'zinc', 3, caps=(False, False), tint=(.5, .47, .45))
    for i in range(17):  # canes: each leans a little differently
        x, y, h = .34 + luck(-.11, .11), .40 + luck(-.07, .09), luck(2.15, 2.6); top = np.array([.30 + (x - .34) * 1.5 + luck(-.05, .05), .07 + luck(0, .09), h]); foot = np.array([x, y, -.03]); q = np.linspace(0, 1, 9); rr = np.where(np.arange(9) % 2, 1.13, .94) * (1 - .3 * q); m.tube(foot + (top - foot) * q[:, None], .0125, 'wood', 5, scale=rr, tint=np.array([1, .84, .52]) * luck(.75, 1.1))
    for z, w in ((.55, .145), (1.45, .125)): y = .40 - .33 * z / 2.4; a2 = np.linspace(0, 2 * math.pi, 15); m.tube(np.stack([.335 + w * np.cos(a2), y + .11 * np.sin(a2), z + .02 * np.cos(a2)], -1), .011, 'bits', 6, caps=(False, False), tint=(.95, .95, .95)); ropy(m.rows[-1])
    m.snow(deep=.07, step=.022, faces=700, above=.8, hang=.2, least=.015); m.drift(.02, 1.0, .15, M=at(-.7, .40), way=(0, 1), rings=5, n=16); m.drift(.02, .7, .11, M=at(.34, .40), way=(0, 1), rings=5, n=14); return m.shade(.5, 64)


def ropy(row):
    """Puts the strands of the rope sheet on a tube."""
    u0, v0, u1, v1 = bit('rope', 4); u, v = row['UV'].T; v = v - v.min(); row['UV'] = np.stack([u * .6, v0 + v / max(1e-6, v.max()) * (v1 - v0)], -1)


ALL = dict(mast=mast, lamps=lamps, sign=sign, bamboo=bamboo, speaker=speaker, stake=stake, slats=slats, judges=judges, shed=shed, sacks=sacks, tools=tools, rolls=rolls)
VIEW = dict(mast=((1.6, -2.6, 1.7), (0, 0, 1.5)), lamps=((1.3, 2.9, 1.9), (0, .1, 2.1)), sign=((.9, 2.5, 1.5), (0, 0, 1.1)), judges=((-6.4, 6.2, 2.6), (0, 0, 2.3)), shed=((-6.8, 8.4, 2.2), (0, 0, 2.0)), sacks=((1.5, 1.9, 1.3), (0, 0, .35)), tools=((.9, 3.4, 1.5), (.3, 0, .9)), rolls=((.5, 2.9, 1.5), (-.25, 0, .8)), slats=((.8, 2.4, 1.2), (0, 0, .6)), speaker=((.5, 1.4, 1.5), (0, 0, 1.3)), bamboo=((.6, 1.9, 1.2), (0, 0, 1.0)), stake=((.6, 1.6, .9), (0, 0, .6)))

if __name__ == '__main__':
    which = sys.argv[3].split(',') if len(sys.argv) > 3 else None; begin(31); done = {}
    for n, f in ALL.items():
        if which is None or n in which: seed(200 + len(n) * 3); done[n] = f()
    if which is None: write('things_park', list(done.values()), sys.argv[1])
    for n, m in done.items(): print(n, m.count)
    if len(sys.argv) > 2 and sys.argv[2] != '-':
        k = which[0]; items = [(m, at(0, 0, 2.2)) if n == 'lamps' else (m, at(0, 0, 1.3)) if n == 'speaker' else (m, at(i * 1.6)) if len(done) > 1 else (m, None) for i, (n, m) in enumerate(done.items())]
        preview(items, sys.argv[2], cam=VIEW[k][0], to=VIEW[k][1], lens=50, size=(840, 600), samples=14, sun=(300, 12))
