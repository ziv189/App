# The Bake-Off: what stands around the finish of the competitions. Stands of scaffold and planks, light towers, the judges'
# tower, the frame of the big board, the arch, the start gates and the boards along the run.
#
#   python art/things_arena.py <folder for the game> [picture to look at] [which one]
#
# Everything has to be seen from far away, so these are not as fine as what stands beside Button Shack. Sizes are those of
# src/sim/land/regions/park-arena.js. The colors are those of a kitchen: cream, tomato, mustard, a blue like old enamel.

import sys
from things_kit import *

ZINC = dict(tint=(.84, .85, .87))
CREAM, TOMATO, MUSTARD, ENAMEL = (.74, .68, .55), (.46, .045, .030), (.62, .33, .040), (.035, .085, .20)
WOOD = lambda a=1: np.array([.66, .58, .50]) * luck(.72, 1.15) * a
SLOPE = math.tan(math.radians(27))
ROWS, ROW, RISE = 7, 9 / 7, 9 / 7 * SLOPE            # the same in src/view/things/crowd.js
tread = lambda i: 3.4 - SLOPE * 4.5 + RISE * (i + .5) - .14


def pipe(m, a, b, r=.026, n=5, **look): m.tube([a, b], r, 'zinc', n, caps=(False, False), **{**ZINC, **look})


def cloth(m, M, w, h, tint, sag=.05, n=8, k=3, both=True):
    """A banner that hangs between its corners: w along x, h down from z = 0, facing +y."""
    x = np.linspace(-.5, .5, n + 1); z = np.linspace(0, 1, k + 1); o = luck(0, 99)
    G = np.array([[(a * w, sag * (.5 * math.sin(a * 17 + o + c * 2) + .8 * mnoise.noise(Vector((a * w * .9, c * h, o)))) * (.35 + c), -c * h - sag * .5 * (1 - 4 * a * a) * (1 - c)) for a in x] for c in z])
    return m.net(G, 'weave', M=M, both=both, tint=tint)


def words(text, size, sheet='paint', deep=.03, **look):
    """Letters as a model, upright in x and z, facing +y, around the middle."""
    c = bpy.data.curves.new('t', 'FONT'); c.body = text; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = deep; c.resolution_u = 2; c.offset = size * .012
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update(); m = Model('words')
    M = at(rz=180) @ at(rx=90); m.solid(o, sheet, M=M, sharp=30, **look); bpy.data.objects.remove(o); return m


def stand():
    """Seven rows, 25 m wide. y = 4.5 is its front, and z = 0 the snow under its middle."""
    m = Model('stand'); W = 12.5; top = lambda y: 3.4 - SLOPE * y
    for i in range(ROWS):
        y1 = 4.5 - ROW * i; y0 = y1 - ROW; z = tread(i)
        for k in range(3):  # planks to stand on, the last one is the bench
            for a, b in ((-W, -4.1), (-4.08, 4.1), (4.12, W)):
                wide, y, up = ((.40, y1 - .22, 0), (.40, y1 - .64, 0), (.30, y0 + .24, .42))[k]
                m.box(at((a + b) / 2, y, z + up), (b - a, wide, .05), 'wood', edge=0, skip='<' if a == -W else '<>', tint=WOOD(1.25 if k < 2 else 1.5))
        m.box(at(0, y1 - .01, z - .13), (2 * W, .03, .20), 'wood', edge=0, skip='<>', tint=WOOD(1.2))  # its front edge
        m.add([(-W, y0 + .06, z), (W, y0 + .06, z), (W, y0 + .06, z + .5), (-W, y0 + .06, z + .5)], [(0, 1, 0)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], [(0, 1, 2), (0, 2, 3)], 'paint', tint=(.03, .03, .035))
        for x in np.linspace(-W + .1, W - .1, 9): m.beam((x, y0 + .24, z - .05), (x, y0 + .24, z + .40), .05, .05, 'zinc', edge=0, **ZINC)
    # the scaffold: both ends and the back can be seen
    for x in (-W, W):
        for i in range(ROWS + 1): y = 4.5 - ROW * i; pipe(m, (x, y, -.9), (x, y, top(y) + (1.05 if i else .2)))
        pipe(m, (x, 4.5 - ROW, top(4.5 - ROW) + 1.0), (x, -4.5, top(-4.5) + 1.0)); pipe(m, (x, 4.5 - ROW, top(4.5 - ROW) + .5), (x, -4.5, top(-4.5) + .5))
        for z, y in ((.35, 4.5), (1.9, 2.9), (3.6, -.4)): pipe(m, (x, y, z), (x, -4.5, z))
        pipe(m, (x, 2.0, -.2), (x, -4.5, 4.9)); pipe(m, (x, -4.5, -.2), (x, .8, 2.9))
        s = 1 if x > 0 else -1; cloth(m, at(x + s * .05, -2.5, 3.3, rz=-90 * s), 3.6, 2.5, MUSTARD if s > 0 else ENAMEL, .09)
    for x in np.linspace(-W, W, 11)[1:-1]: pipe(m, (x, -4.5, -.9), (x, -4.5, top(-4.5) + 1.05)); pipe(m, (x, 4.42, -.6), (x, 4.42, 1.1), n=4)
    for z in (.5, 2.3, 4.1, 5.6, 6.2, 6.72): pipe(m, (-W, -4.52, z), (W, -4.52, z))
    for i in range(5): x = -W + 5 * i; s = i % 2; pipe(m, (x + 5 * s, -4.55, -.2), (x + 5 - 5 * s, -4.55, 5.6))
    for i, t in enumerate((CREAM, TOMATO, CREAM, ENAMEL, CREAM)): cloth(m, at(-10 + 5 * i, -4.58, 6.70, rz=180), 4.9, 1.0, t, .05); cloth(m, at(-10 + 5 * i, 4.56, 1.28), 4.94, 1.15, (TOMATO, CREAM, MUSTARD, CREAM, ENAMEL)[i], .05)
    # snow nobody has trodden away: on the benches at both ends and behind the last row
    o = Vector((luck(0, 99), 0, 0)); m.snow(deep=.09, step=.13, faces=1100, above=.9, hang=.2, least=.03, keep=lambda x, y, z: z < 5.6 and mnoise.noise(Vector((x * .35, y * .5, 0)) + o) + abs(x) / W * .75 > .62)
    return m.shade(1.5, 48)


def tower():
    """A mast of 26 m, a lattice on four legs, with a frame of 4 x 7 lamps that look ahead and down."""
    m = Model('tower'); H = 26; half = lambda z: .62 - .0125 * z; n = 15; zs = [H * (1 - (1 - i / n) ** 1.08) for i in range(n + 1)]
    for sx in (-1, 1):
        for sy in (-1, 1): m.tube([(sx * half(z), sy * half(z), z) for z in (-.9, 9, 18, H)], .055, 'zinc', 5, caps=(False, True), **ZINC)
    for i in range(n):
        a, b = zs[i], zs[i + 1]; p, q = half(a), half(b); s = 1 if i % 2 else -1
        for turn in range(4): M = at(rz=turn * 90); m.beam((M @ [-s * p, p, a, 1])[:3], (M @ [s * q, q, b, 1])[:3], .05, .05, 'zinc', edge=0, skip='<>', **ZINC); m.beam((M @ [-q, q, b, 1])[:3], (M @ [q, q, b, 1])[:3], .05, .05, 'zinc', edge=0, skip='<>', **ZINC)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(at(sx * .62, sy * .62, .1), (.7, .7, .5), 'stone', edge=.03, tint=(.8, .8, .82))
    # the frame: z = 23 to 27, tipped down, with a walk behind it
    F = at(0, .62, 25.0, rx=20 - 40)
    for z in (-1.95, -.65, .65, 1.95): m.box(F @ at(0, -.06, z), (7.1, .09, .09), 'zinc', edge=0, **ZINC)
    for x in (-3.5, -1.2, 1.2, 3.5): m.box(F @ at(x, -.14, 0, ry=90), (4.0, .09, .09), 'zinc', edge=0, **ZINC)
    for i in range(4):
        for j in range(7):
            M = F @ at(-3.06 + j * 1.02, .10, -1.5 + i * 1.0, rx=luck(-3, 3), rz=(j - 3) * -3 + luck(-3, 3)); b, f = -.20, .16
            P = [(-.20, b, -.18), (.20, b, -.18), (.20, b, .18), (-.20, b, .18), (-.43, f, -.38), (.43, f, -.38), (.43, f, .38), (-.43, f, .38)]
            for q, nn in (((0, 1, 2, 3), (0, -1, 0)), ((0, 1, 5, 4), (0, -.5, -1)), ((3, 2, 6, 7), (0, -.5, 1)), ((0, 3, 7, 4), (-1, -.5, 0)), ((1, 2, 6, 5), (1, -.5, 0))): v = [P[k] for k in q]; m.add(v, [nn] * 4, [(a[0] + a[1], a[2] + a[1]) for a in v], [(0, 1, 2), (0, 2, 3)], 'paint', M=M, tint=(.05, .052, .058), wear=.14)
            m.tile(M @ at(0, f - .01, 0, rz=180), .86, .76, 'lamp', tint=(1, .86, .62), glow=.95)
    m.box(at(0, -.55, 22.9), (5.6, .7, .05), 'zinc', edge=0, **ZINC)
    for z in (23.4, 23.95): pipe(m, (-2.8, -.9, z), (2.8, -.9, z))
    for x in (-2.8, 0, 2.8): pipe(m, (x, -.9, 22.9), (x, -.9, 23.95))
    for z in np.arange(1, 22.6, .9): m.box(at(0, -half(z) - .1, z), (.42, .035, .035), 'zinc', edge=0, **ZINC)
    for x in (-.21, .21): pipe(m, (x, -half(0) - .1, 0), (x, -half(23) - .1, 23), .02, 4)
    m.snow(deep=.16, step=.08, faces=500, above=20, hang=.3, least=.03); return m.shade(1.5, 40, dark=.1)


def checks(m, M, w, h, n, k, a, b):
    """Kitchen cloth in squares: w along x, h along y, seen from above and below."""
    for i in range(n):
        for j in range(k):
            x, y = (i / n - .5) * w, (j / k - .5) * h; c = (i + j) % 2
            for s in (1, -1): q = [(x, y, s * .006), (x + w / n, y, s * .006), (x + w / n, y + h / k, s * .006), (x, y + h / k, s * .006)]; m.add(q, [(0, 0, s)] * 4, [(p[0], p[1]) for p in q], [(0, 1, 2), (0, 2, 3)], 'weave', M=M, tint=a if c else b)


def judges():
    """5 x 5 m, 8 m high, with a flat roof to land on. It looks west, down the hill: the run and the pipe are to the left and behind."""
    m = Model('tower5'); H = 8; F = 4.7; B = 2.36; roof = H - .30
    for x in (-B, B):
        for y in (-B, B): m.box(at(x, y, (roof - .9) / 2, ry=90), (roof + .9, .22, .22), 'wood', edge=.012, cuts=3, tint=(.52, .45, .39))
    for turn in range(4):
        M = at(rz=turn * 90) @ at(0, B, 0)
        for a, b in (((-B, 0, .1), (B, 0, 4.3)), ((B, 0, .1), (-B, 0, 4.3))): m.beam((M @ [*a, 1])[:3], (M @ [*b, 1])[:3], .07, .17, 'wood', up=(M[:3, 1]), edge=0, cuts=2, tint=WOOD(.8))
        m.box(M @ at(0, .03, F - .12), (2 * B + .5, .12, .26), 'wood', edge=.01, cuts=3, tint=WOOD(.7)); m.box(M @ at(0, .03, roof - .14), (2 * B + .6, .12, .24), 'wood', edge=.01, cuts=3, tint=WOOD(.7))
        for i in range(7): m.board(M @ at(0, .02, F + .08 + i * .165), 2 * B + .2, .16, .03, 2, tint=WOOD(.9) if turn else WOOD(1))   # planks up to the counter
        if turn in (1, 2, 0):  # left, back and ahead are open: a counter, and above it an awning
            m.box(M @ at(0, .18, F + 1.20), (2 * B + .4, .50, .06), 'wood', edge=.01, cuts=3, tint=(.74, .64, .53)); checks(m, M @ at(0, .62, roof - .44, rx=-24), 2 * B + .5, 1.05, 11, 3, CREAM, TOMATO)
            for i in range(12): x = -B - .2 + (2 * B + .4) * (i + .5) / 12; checks(m, M @ at(x, 1.11, roof - .76, rx=90), (2 * B + .5) / 12, .24, 1, 1, CREAM if i % 2 else TOMATO, CREAM if i % 2 else TOMATO)
        else:
            for i in range(9): m.board(M @ at(0, .02, F + 1.24 + i * .165), 2 * B + .2, .16, .03, 2, tint=WOOD(.9))
    m.box(at(0, 0, F), (2 * B, 2 * B, .08), 'wood', edge=0, tint=(.5, .44, .38)); m.box(at(0, 0, roof - .03), (2 * B + .6, 2 * B + .6, .07), 'wood', edge=0, tint=(.30, .26, .23))
    # five marks on sticks, held out over the counter to where everybody can read them
    for i, n in enumerate((7, 9, 8, 10, 6)):
        M = at(-B - .40, -1.75 + i * .87, F + 1.72 + .05 * (i % 2), rz=90, rx=0) @ at(ry=luck(-7, 7)); c = (CREAM, MUSTARD, CREAM, TOMATO, CREAM)[i]
        m.turned(M @ at(rx=90), [(0, -.015), (.33, -.015), (.33, .015), (0, .015)], 'plastic', 16, tint=c); m.put(words(str(n), .50, 'paint', .006, tint=(.02, .02, .025), wear=.1), M @ at(0, .022, 0)); m.box(M @ at(0, 0, -.50, ry=90), (.42, .035, .02), 'wood', edge=0, tint=(.8, .65, .45))
    for x in (-1.3, 1.3): m.turned(at(x * .6, x, roof - .12), [(0, -.22), (.10, -.20), (.13, -.12), (.05, -.04), (.02, 0)], 'bits', 8, tint=(1, .66, .30), glow=.5)   # two lamps under the roof
    for i in range(22): m.box(at(B + .35, -1.4 + (i % 11) * .0, .2 + i * .22), (.5, .05, .04), 'wood', edge=0, tint=WOOD())
    for y in (-1.66, -1.14): m.box(at(B + .35, y, 2.5, ry=90), (5.6, .07, .05), 'wood', edge=0, tint=WOOD(.8))
    sn = m.snow(deep=.28, step=.09, faces=900, above=roof - .1, hang=.3, lump=.08, least=.05); P = sn['P']; i = (np.abs(P[:, 0]) < 2.5) & (np.abs(P[:, 1]) < 2.5) & (P[:, 2] > H - .16); P[i, 2] = np.maximum(P[i, 2], H + .02)
    return m.shade(1.5, 56)


def board():
    """The frame of the big screen, 15 x 8 m, from 5 m up. The picture is put on it by the game, at y = 0.42."""
    m = Model('bigboard')
    for x in (-6, 6):
        for y in (-.35, .25): m.tube([(x, y, -1), (x, y, 13)], .11, 'zinc', 7, caps=(False, True), **ZINC)
        for i in range(9): z = i * 1.5; m.beam((x, -.35, z), (x, .25, z + (1.5 if i % 2 else 0)), .05, .05, 'zinc', edge=0, skip='<>', **ZINC)
        m.beam((x, -.35, 6), (x, -4.2, -.6), .12, .12, 'zinc', edge=0, **ZINC); m.box(at(x, -.05, .05), (1.5, 1.7, .6), 'stone', edge=.04, tint=(.8, .8, .82)); m.box(at(x, -4.2, -.2), (1.1, 1.1, .6), 'stone', edge=.04, tint=(.8, .8, .82))
    m.box(at(0, 0, 9), (15, .76, 8), 'paint', edge=.03, tint=(.020, .021, .025), wear=.12)
    for s in (-1, 1): m.box(at(0, .44, 9 + s * 3.9), (15.1, .16, .22), 'zinc', edge=.02, cuts=2, **ZINC); m.box(at(s * 7.42, .44, 9, ry=90), (7.9, .16, .22), 'zinc', edge=.02, cuts=2, **ZINC)
    for i in range(5):
        for j in range(3): m.box(at(-6 + i * 3, -.42, 6.4 + j * 2.6), (2.7, .10, 2.3), 'paint', edge=.02, tint=(.05, .052, .056), wear=.18); m.tile(at(-6.6 + i * 3, -.48, 6.9 + j * 2.6), .6, .6, 'grille', tint=(.8, .8, .8))
    m.box(at(0, -.9, 4.9), (14.6, .9, .05), 'zinc', edge=0, **ZINC)
    for z in (5.45, 6.0): pipe(m, (-7.3, -1.32, z), (7.3, -1.32, z))
    for x in np.linspace(-7.3, 7.3, 7): pipe(m, (x, -1.32, 4.9), (x, -1.32, 6.0))
    m.snow(deep=.30, step=.10, faces=800, above=4.8, hang=.4, least=.05); m.icicles((-7.4, .50, 4.98), (7.4, .50, 4.98), every=.30, long=(.05, .5), thick=.014, skip=.5); return m.shade(1.5, 48)


def arch():
    """A sausage of cloth full of air, striped like a tea towel: 40 m between its feet, its belly 6.2 m over the snow."""
    m = Model('arch'); X, Z, R = 20, 7.0, 2.6; r = .78; path = [(-X, 0, z) for z in np.linspace(-.6, Z - R, 6)]; path += [(-X + R - R * math.cos(a), 0, Z - R + R * math.sin(a)) for a in np.linspace(0, math.pi / 2, 7)[1:]]; path += [(x, 0, Z) for x in np.linspace(-X + R, X - R, 36)[1:]]
    path += [(X - R + R * math.sin(a), 0, Z - R + R * math.cos(a)) for a in np.linspace(0, math.pi / 2, 7)[1:]] + [(X, 0, z) for z in np.linspace(Z - R, -.6, 6)[1:]]; p = np.array(path); long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); S = np.arange(0, long[-1], .62); q = np.stack([np.interp(S, long, p[:, i]) for i in range(3)], -1)
    for k in range(0, len(S) - 1, 2):  # seams every 1.2 m, pulled in, and a stripe beside every second one
        e = min(k + 3, len(S)); g = q[k:e]; s = np.where((np.arange(len(g)) + k) % 2 == 0, .955, 1.045) * r; n = k // 2; word = 24 <= n <= 35 - 0 and False
        c = (TOMATO if n % 6 == 0 else ENAMEL if n % 6 == 3 else CREAM); m.tube(g, 1, 'weave', 14, scale=s, caps=(False, False), up=(0, 1, 0), tint=np.array(c) * (1.06 if c is CREAM else 1))
    for s in (-1, 1):
        m.turned(at(s * X, 0, .1), [(1.15, -.5), (1.12, .1), (.80, .55)], 'weave', 14, tint=MUSTARD)
        for a in (-1, 1): m.tube([(s * X, a * .6, 4.4), (s * X, a * 3.6, -.2)], .012, 'bits', 4, caps=(False, False), tint=(.9, .9, .9))
    # a flat band of cloth in front of its belly and behind it, with the words
    for s in (1, -1): M = at(0, s * .86, Z, rz=0 if s > 0 else 180); cloth(m, M @ at(0, 0, .70), 17.5, 1.40, np.array(CREAM) * 1.12, .03, 16, 2, both=False); m.put(words('THE BAKE-OFF', 1.62, 'weave', .012, tint=TOMATO), M @ at(0, .10, .0))
    return m.shade(1.5, 48)


def gatepost():
    """3.4 m with a padded foot, and a flag."""
    m = Model('gatepost'); m.tube([(0, 0, -.6), (0, 0, 3.5)], .09, 'wood', 8, tint=(.55, .48, .42)); m.tube([(0, 0, -.1), (0, 0, .2), (0, 0, 1.75), (0, 0, 1.9)], 1, 'weave', 12, scale=[.20, .235, .235, .18], tint=TOMATO)
    for z in (.5, 1.0, 1.5): m.turned(at(0, 0, z), [(.237, -.03), (.243, 0), (.237, .03)], 'weave', 12, tint=CREAM)
    m.snow(deep=.06, step=.03, faces=160, above=1.5, least=.015); m.drift(.22, .7, .16, way=(.2, 1), rings=4, n=12); return m.shade(.6, 48)


def gatebeam():
    """9.8 m of plank over the gate with a kitchen clock in its middle. The narrow gate pulls it together."""
    m = Model('gatebeam')
    for i in range(3): m.box(at(0, 0, .12 + i * .235), (9.8, .07, .23), 'wood', edge=.008, cuts=4, tint=WOOD(.95))
    for x in (-4.3, -2.2, 2.2, 4.3): m.box(at(x, .0, .35, ry=90), (.78, .10, .12), 'wood', edge=.008, tint=WOOD(.7))
    for s in (1, -1):
        M = at(0, s * .10, .36, rz=0 if s > 0 else 180); m.turned(M @ at(rx=-90), [(0, .045), (.44, .045), (.44, .0), (.50, .0), (.50, .08), (.44, .09), (.43, .05)], 'paint', 20, tint=TOMATO, wear=.12); m.turned(M @ at(rx=-90), [(.435, .05), (0, .051)], 'plastic', 20, tint=CREAM)
        for h in range(12): a = h * math.pi / 6; m.box(M @ at(.36 * math.sin(a), .058, .36 * math.cos(a), ry=h * 30 + 90), (.10 if h % 3 == 0 else .05, .004, .025), 'paint', edge=0, tint=(.02, .02, .025), wear=.05)
        for a, l, w in ((-62, .22, .035), (12, .31, .022)): t = math.radians(a); m.box(M @ at(math.sin(t) * l / 2, .066, math.cos(t) * l / 2, ry=a + 90), (l, .006, w), 'paint', edge=0, tint=(.02, .02, .025), wear=.05)
    m.snow(deep=.14, step=.05, faces=500, above=.5, hang=.3, least=.03); m.icicles((-4.8, .03, .0), (4.8, .03, .0), every=.22, long=(.04, .24), thick=.008, skip=.55); return m.shade(.8, 48, ground=False, dark=.12)


def waiting():
    """A little roof beside the gate, where the next one waits: three walls, a bench, a hook for the gloves. It opens along y."""
    m = Model('waiting')
    for x in (-1.3, 1.3):
        for y, h in ((-.9, 2.15), (.9, 2.5)): m.box(at(x, y, h / 2 - .3, ry=90), (h + .6, .12, .12), 'wood', edge=.008, tint=WOOD(.7))
        for i in range(13): m.board(at(x * 1.04, 0, .05 + i * .165, rz=-90 if x > 0 else 90), 1.9, .16, .026, 1, tint=WOOD(.9))
    for i in range(13): m.board(at(0, -.96, .05 + i * .165, rz=180), 2.7, .16, .026, 2, tint=WOOD(.9)); m.board(at(0, -.92, .05 + i * .165), 2.5, .16, .01, 1, tint=WOOD(.5))
    m.box(at(0, -.62, .45), (2.4, .42, .06), 'wood', edge=.008, tint=WOOD(1.1)); m.box(at(0, 0, 2.38, rx=11), (3.1, 2.4, .06), 'tin', edge=0, tint=(.6, .6, .62)); m.box(at(0, .0, -.05), (2.7, 1.9, .08), 'wood', edge=0, tint=WOOD(.8))
    m.turned(at(0, .0, 2.12), [(0, -.16), (.07, -.14), (.09, -.08), (.03, 0)], 'bits', 8, tint=(1, .62, .28), glow=.35)
    m.snow(deep=.26, step=.06, faces=900, above=1.9, hang=.3, least=.04); m.drift(1.2, 1.1, .35, way=(0, -1), rings=5, n=18); return m.shade(1, 56)


def hoarding(name, tint):
    """Eight meters of cloth between stakes along the run, a hand over the snow. y is toward the run, its left stake stands at x = -4."""
    m = Model(name)
    for x in (-4, -1.33, 1.33): m.tube([(x, 0, -.5), (x, 0, 1.22)], .035, 'wood', 6, tint=(.66, .58, .50))
    n = 12; o = luck(0, 99); G = np.array([[(x, .045 + .05 * mnoise.noise(Vector((x * 1.3, c, o))) * (1 + c), 1.10 - c * .92 - .03 * abs(math.sin((x + 4) / 2.67 * math.pi))) for x in np.linspace(-4, 4, n + 1)] for c in (1, .5, 0)]); m.net(G, 'weave', both=True, tint=tint)
    m.tube([(-4, .0, 1.12), (0, .0, 1.08), (4, .0, 1.12)], .012, 'bits', 4, caps=(False, False), tint=(.9, .9, .9))
    G = np.array([[(x, .25 - .5 * c, (.20 + .10 * mnoise.noise(Vector((x * .8, c * 3, o)))) * math.sin(math.pi * c) * min(1, (4 - abs(x)) * 1.6) - .04) for x in np.linspace(-4, 4, 17)] for c in (0, .3, .7, 1)]); m.net(G[::-1], 'snow', flag='drape'); return m.shade(.6, 40)


PLAIN = dict(cream=CREAM, tomato=TOMATO, mustard=MUSTARD, enamel=ENAMEL)
ALL = dict(stand=stand, tower=tower, judges=judges, board=board, arch=arch, gatepost=gatepost, gatebeam=gatebeam, waiting=waiting, **{f'hoarding{k}': (lambda k=k: hoarding(f'hoarding{k}', PLAIN[k])) for k in PLAIN})
VIEW = dict(stand=((-16, 19, 6), (0, 0, 2.5)), tower=((6, 12, 20), (0, 0, 24)), judges=((-9, 9, 5), (0, 0, 4.5)), board=((-9, 19, 4), (0, 0, 6.5)), arch=((-8, 26, 3), (0, 0, 4)), gatebeam=((2, 6, 1), (0, 0, .4)), waiting=((2.5, 5, 2), (0, 0, 1.1)))

if __name__ == '__main__':
    which = sys.argv[3].split(',') if len(sys.argv) > 3 else None; begin(41); done = {}
    for i, (n, f) in enumerate(ALL.items()):
        if which is None or n in which: seed(300 + i); done[n] = f()
    if which is None: write('things_arena', list(done.values()), sys.argv[1])
    for n, m in done.items(): print(n, m.count)
    if len(sys.argv) > 2 and sys.argv[2] != '-': k = next(iter(done)) if which is None else which[0]; preview([(m, at(i * 30)) for i, m in enumerate(done.values())], sys.argv[2], cam=VIEW[k][0], to=VIEW[k][1], lens=55, size=(900, 560), samples=10, sun=(300, 14))
