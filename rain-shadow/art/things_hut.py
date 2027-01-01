# Button Shack: dark weathered planks on stones, half a meter of snow on the roof, a stove, warm light in the window.
#
#   python art/things_hut.py <folder for the game> [picture to look at] [what]
#
# z = 0 is where the simulation counts from: the roof you can land on begins 2.4 m above it at the eaves and rises by 34
# degrees to the ridge, 5 m long and 4 m wide (HUT in src/sim/land/things.js). That is the top of the snow. The wood lies
# under it. The snow around the hut is lower, 55 cm in front and 25 cm behind.
# The wood pile, the bench, the steps and what leans on the wall are models of their own, so that each stands on the ground.

import sys
from things_kit import *

EAVES, PITCH, L, W = 2.4, math.tan(math.radians(34)), 2.5, 2.0
DEEP = .43                                   # the snow on the boards, measured straight up
wood = lambda x: EAVES + PITCH * (W - abs(x)) - DEEP   # the upper side of the boards
SIDE, FRONT = W + .09, L + .09               # the walls stand a hand outside of the block you can land on
OUT, OVER = .46, .52                         # how far the roof stands over them
OLD = lambda: np.array([.50, .44, .385]) * luck(.62, 1.15)
TRIM = lambda: np.array([.34, .29, .25]) * luck(.85, 1.15)
WARM = (1, .60, .27)                         # a lamp with a yellow bulb, and a stove
IRON = dict(sheet='paint', tint=(.020, .018, .017), wear=.34)
facing = lambda m, side: at(side * SIDE, 0, 0, rz=-90 * side)   # a wall on one side: x along it, y outward


def window(m, M, w=.84, h=.66, shutters=True, glow=1.0):
    """The frame stands out of the wall a little, the light is behind it."""
    m.tile(M @ at(0, .012, 0, rz=180), w, h, 'room', tint=WARM, glow=glow * .30)
    for s in (-1, 1): m.box(M @ at(s * (w / 2 + .03), .045, 0, ry=90), (h + .16, .075, .075), 'wood', tint=TRIM())
    for s in (-1, 1): m.box(M @ at(0, .050, s * (h / 2 + .03)), (w + .20, .085, .070), 'wood', tint=TRIM())
    m.box(M @ at(0, .085, -h / 2 - .075), (w + .30, .17, .035), 'wood', tint=TRIM()); m.box(M @ at(0, .030, 0, ry=90), (h, .030, .035), 'wood', tint=TRIM(), skip='<>'); m.box(M @ at(0, .032, .02), (w, .030, .032), 'wood', tint=TRIM(), skip='<>')
    if not shutters: return
    for s in (-1, 1):
        for i in range(3): m.board(M @ at(s * (w / 2 + .135 + i * .142), .035, 0, ry=90), h + .08, .136, .022, 1, tint=(.13 * luck(.8, 1.2), .15, .125))
        for z in (-.2, .2): m.board(M @ at(s * (w / 2 + .275), .056, z), .40, .07, .02, 1, tint=(.11, .125, .105))


def door(m, M, w=.86, h=1.90):
    """z = 0 is the sill."""
    for i in range(5): m.board(M @ at(-w / 2 + .086 + i * .172, -.005, h / 2, ry=90), h, .168, .035, 3, tint=np.array([.42, .30, .215]) * luck(.8, 1.15))
    for z in (.34, 1.42): m.board(M @ at(0, .030, z), w - .05, .13, .026, 1, tint=(.36, .26, .19)); m.box(M @ at(-.10, .060, z + .0), (.62, .006, .045), **IRON); [m.bolt((M @ [x, .062, z, 1])[:3], M[:3, 1], .010, tint=(.3, .28, .26)) for x in (-.34, -.1, .14)]
    m.board(M @ at(0, .028, .88, ry=-51), 1.28, .12, .024, 1, tint=(.36, .26, .19))
    for s in (-1, 1): m.box(M @ at(s * (w / 2 + .045), .030, h / 2 + .03, ry=90), (h + .08, .11, .09), 'wood', tint=TRIM(), cuts=2)
    m.box(M @ at(0, .035, h + .055), (w + .30, .13, .11), 'wood', tint=TRIM()); m.box(M @ at(0, .060, -.03), (w + .16, .24, .06), 'wood', tint=(.55, .50, .44))
    m.tube([(M @ [.33, .035, .98, 1])[:3], (M @ [.33, .085, .98, 1])[:3], (M @ [.33, .09, 1.02, 1])[:3], (M @ [.33, .09, 1.14, 1])[:3], (M @ [.33, .035, 1.16, 1])[:3]], .010, 'slide', 7, tint=(.02, .02, .02), wear=.9)
    # a pane in the door, as large as a book
    m.tile(M @ at(0, .0325, 1.66, rz=180), .26, .20, 'room', tint=WARM, glow=.26); [m.box(M @ at(0, .040, 1.66 + s * .115), (.33, .03, .03), 'wood', tint=TRIM()) for s in (-1, 1)]; [m.box(M @ at(s * .145, .040, 1.66, ry=90), (.20, .03, .03), 'wood', tint=TRIM()) for s in (-1, 1)]


def hut():
    m = Model('hut')
    # stones in the snow, and the sill beams on them
    for s in (-1, 1):
        for i in range(8): m.stone(at(s * (SIDE - .02) + luck(-.03, .03), -L + .22 + i * .655, -.50 + luck(-.05, .05), rz=luck(0, 360)), (luck(.38, .6), luck(.34, .5), luck(.36, .56)), tint=(.75, .76, .78))
    for i in range(8):
        x = -1.9 + i * .54
        if not -1.2 < x < -.25: m.stone(at(x, FRONT - .02, -.56 + luck(-.05, .05), rz=luck(0, 360)), (luck(.42, .6), luck(.34, .5), luck(.40, .60)), tint=(.75, .76, .78))
    for s in (-1, 1): m.box(at(s * (SIDE - .02), 0, -.19, rz=90), (2 * FRONT + .30, .17, .19), 'wood', edge=.016, cuts=5, tint=(.36, .31, .27)); m.box(at(0, s * (FRONT - .02), -.17), (2 * SIDE + .34, .17, .17), 'wood', edge=.016, cuts=4, tint=(.36, .31, .27))

    # walls: each row of planks begins under the one above it
    low, row = -.08, .182
    def wall(M, half, top, holes):
        """Rows of planks between -half and half, with room for doors and windows: (from, to, low, high)."""
        for i in range(int((top - low) / row) + 1):
            z = low + row * (i + .5); cuts = sorted([(a - .03, b + .03) for a, b, c, d in holes if c < z < d]); x = -half
            for a, b in cuts + [(half, half)]:
                while a - x > .05:
                    e = a if a - x < luck(1.9, 3.2) else x + luck(1.2, 1.9)
                    m.board(M @ at((x + e) / 2, -.012, z + luck(-.002, .002), rx=2.2), e - x - .003, row + .022, .030, max(1, int((e - x) / .9)), tint=OLD(), ends=''); x = e
                x = b
    top = wood(SIDE) - .15
    for s in (-1, 1): wall(facing(m, s), FRONT, top, [(-.45, .45, .80, 1.40)]); window(m, facing(m, s) @ at(0, .0, 1.103), w=.84, h=.55, shutters=s > 0)
    m.add([(-SIDE, -FRONT, -.1), (SIDE, -FRONT, -.1), (SIDE, -FRONT, top), (0, -FRONT, wood(0) - .1), (-SIDE, -FRONT, top)], [(0, -1, 0)] * 5, [(x, -z) for x, z in ((-SIDE, -.1), (SIDE, -.1), (SIDE, top), (0, wood(0)), (-SIDE, top))], [(0, 1, 2), (0, 2, 4), (2, 3, 4)], 'boards', tint=(.55, .49, .44))
    F = at(0, FRONT, 0); wall(F, SIDE, top, [(-1.17, -.23, -.3, 1.74), (.42, 1.32, .80, 1.40)]); door(m, F @ at(-.70, 0, -.20)); window(m, F @ at(.87, 0, 1.103), w=.84, h=.55)
    n = 21  # the gable: upright boards that end under the slope, with laths over the gaps
    for i in range(n):
        x0, x1 = -SIDE + 2 * SIDE * i / n, -SIDE + 2 * SIDE * (i + 1) / n; z0 = top - .05; h0, h1 = wood(x0) - .11, wood(x1) - .11; t = .045; u = luck(0, 5); c = OLD()
        m.add([(x0 + .002, FRONT + t, z0), (x1 - .002, FRONT + t, z0), (x1 - .002, FRONT + t, h1), (x0 + .002, FRONT + t, h0)], [(0, 1, 0)] * 4, [(u, x0), (u, x1), (u + h1 - z0, x1), (u + h0 - z0, x0)], [(0, 1, 2), (0, 2, 3)], 'wood', tint=c)
        if i: h = (h0 if x0 < 0 else h0) - .02; m.box(at(x0, FRONT + t + .008, (z0 + h) / 2, ry=90), (h - z0, .018, .034), 'wood', edge=.003, tint=c * .8, skip='<>')
    m.box(at(0, FRONT + .055, top - .05), (2 * SIDE, .035, .09), 'wood', tint=TRIM(), cuts=3)
    for x in (-1, 1):
        for y in (-1, 1): m.box(at(x * (SIDE + .012), y * (FRONT + .012), (top + low) / 2, ry=90), (top - low + .05, .15, .15), 'wood', edge=.01, cuts=3, tint=TRIM())

    # the roof: beams that look out at both ends, rafters, boards, and a plank along every edge
    Y = FRONT + OVER; X = SIDE + OUT
    for x in (-SIDE + .02, -1.05, 0, 1.05, SIDE - .02): m.box(at(x, 0, wood(x) - .115, rz=90), (2 * Y - .12, .13, .15), 'wood', edge=.012, cuts=6, tint=(.40, .345, .30))
    for s in (-1, 1):
        for i in range(8): y = -Y + .42 + i * (2 * Y - .84) / 7; a, b = np.array([s * (SIDE - .15), y, wood(SIDE - .15) - .07]), np.array([s * (X - .03), y, wood(X - .03) - .07]); m.beam(a, b, .08, .10, 'wood', edge=.006, tint=(.38, .33, .29))
        a, b = (0, wood(0)), (s * X, wood(X)); q = [(0, -Y, a[1] - .045), (b[0], -Y, b[1] - .045), (b[0], Y, b[1] - .045), (0, Y, a[1] - .045)]; slope = math.hypot(X, a[1] - b[1]); m.add(q, [(-s * PITCH, 0, -1)] * 4, [(0, 0), (0, slope), (2 * Y, slope), (2 * Y, 0)], [(0, 1, 2), (0, 2, 3)], 'boards', tint=(.52, .46, .41)); m.rows[-1]['UV'] = m.rows[-1]['UV'][:, ::-1]
        q = [(0, -Y, a[1]), (b[0], -Y, b[1]), (b[0], Y, b[1]), (0, Y, a[1])]; m.add(q, [(s * PITCH, 0, 1)] * 4, [(0, 0), (slope, 0), (slope, 2 * Y), (0, 2 * Y)], [(0, 1, 2), (0, 2, 3)], 'wood', tint=(.4, .36, .32))
        m.box(at(s * (X + .010), 0, wood(X) - .045, rz=90), (2 * Y + .05, .032, .13), 'wood', edge=.005, cuts=6, tint=TRIM())
        for y in (-1, 1): m.beam((s * .0, y * (Y + .012), wood(0) - .065), (s * (X + .03), y * (Y + .012), wood(X + .03) - .065), .032, .17, 'wood', edge=.005, cuts=3, tint=TRIM())
    snow = roof(m); snow['P'][:, 2] = np.where(_near(snow['P']), np.maximum(snow['P'][:, 2], _cover(snow['P'])), snow['P'][:, 2])
    for s in (-1, 1): m.icicles((s * (X + .02), -Y + .1, wood(X) - .10), (s * (X + .02), Y - .1, wood(X) - .10), every=.13, long=(.05, .50), thick=.013, skip=.34)

    # the stove pipe: it comes out of the roof at the back, and the snow around it has melted
    P = at(-.75, -1.4, 0); z0, z1 = wood(.75) - .1, 4.18
    m.turned(P, [(.19, z0), (.155, z0 + .16), (.092, z0 + .24)], 'zinc', 14, tint=(.5, .5, .52)); m.turned(P, [(.080, z0), (.080, z0 + .72), (.088, z0 + .73), (.088, z0 + .78), (.080, z0 + .79), (.080, z1), (.072, z1), (.072, z1 - .2)], 'paint', 14, tint=(.022, .020, .020), wear=.45)
    m.turned(P, [(0, z1 + .24), (.155, z1 + .15), (.150, z1 + .142), (0, z1 + .20)], 'paint', 14, tint=(.022, .020, .020), wear=.5); [m.beam((-.75 + .078 * math.cos(a), -1.4 + .078 * math.sin(a), z1 - .05), (-.75 + .11 * math.cos(a), -1.4 + .11 * math.sin(a), z1 + .165), .02, .004, edge=0, **IRON) for a in (0, 2.1, 4.2)]
    m.tube([(-.75, -1.4, z0 + 1.0), (-.06, -1.4, wood(0) + .12)], .006, 'zinc', 5, tint=(.4, .4, .4), caps=(False, False))

    # a lantern beside the door, a thermometer, a horseshoe for luck
    A = F @ at(-1.42, .05, 1.42); m.tube([(A @ [0, 0, .20, 1])[:3], (A @ [0, .16, .24, 1])[:3], (A @ [0, .20, .20, 1])[:3], (A @ [0, .20, .15, 1])[:3]], .009, n=6, **IRON); Q = A @ at(0, .20, 0)
    m.turned(Q, [(0, .15), (.02, .145), (.075, .095), (.075, .085), (.055, .085)], n=8, **IRON); m.turned(Q, [(.045, -.07), (.050, .085)], 'bits', 8, tint=(1, .36, .075), glow=.42); m.rows[-1]['UV'] = np.array([.44, .37]) + (m.rows[-1]['UV'] % 1) * .04; m.turned(Q, [(0, -.10), (.062, -.10), (.062, -.072), (.045, -.07)], n=8, **IRON)
    for a in range(4): m.box(Q @ at(rz=a * 90 + 45) @ at(.058, 0, .005, ry=90), (.16, .006, .006), edge=0, **IRON)
    m.box(F @ at(.10, .038, 1.20), (.085, .012, .30), 'wood', tint=(.5, .42, .34)); m.tile(F @ at(.10, .0452, 1.20, rz=180), .066, .262, 'thermo', tint=(.95, .95, .95))
    a = np.linspace(-2.2, 2.2, 10); m.tube([(-.70 + .065 * math.sin(t), FRONT + .105, 1.845 + .070 * -math.cos(t)) for t in a], .011, n=5, **{**IRON, 'wear': .6})
    return m.shade(1.1, 96, low=-.45)


def _near(P): return (np.abs(P[:, 0]) < W + .06) & (np.abs(P[:, 1]) < L + .06) & (P[:, 2] > EAVES - .1)
def _cover(P): a = .15; return EAVES + PITCH * W - PITCH * (np.sqrt(P[:, 0] ** 2 + a * a) - a) + .035


def roof(m):
    keep = lambda x, y, z: math.hypot(x + .75, y + 1.4) > .27 and z > 1.0
    return m.snow(deep=.50, step=.055, faces=4200, above=1.0, hang=.24, lump=.10, slope=60, keep=keep, least=.04)


def step():
    """Two thick planks in front of the door."""
    m = Model('hutstep')
    for i, (y, z) in enumerate(((.56, .06), (.24, .19))):
        m.box(at(0, y, z), (1.15, .32, .055), 'wood', edge=.010, cuts=3, tint=(.60, .55, .49)); [m.box(at(x, y, z - .22), (.10, .24, .40), 'wood', tint=(.42, .36, .31)) for x in (-.42, .42)]
    m.snow(deep=.06, step=.03, faces=300, keep=lambda x, y, z: abs(x) > .36 + .05 * math.sin(y * 20), least=.012); return m.shade(.5, 64)


def bench():
    """Worn smooth in the middle, where everybody sits down to buckle up."""
    m = Model('hutbench'); m.box(at(0, 0, .44), (1.56, .33, .052), 'wood', edge=.014, cuts=6, tint=(.80, .68, .54)); m.box(at(0, .0, .4675), (.95, .24, .004), 'plastic', edge=.002, tint=(.20, .125, .070))
    for x in (-.58, .58): m.box(at(x, 0, .20, ry=90), (.46, .28, .06), 'wood', edge=.008, tint=(.45, .38, .32)); m.beam((x * .96, 0, .12), (x * .55, 0, .40), .06, .05, 'wood', tint=(.45, .38, .32))
    m.snow(deep=.10, step=.026, faces=420, keep=lambda x, y, z: abs(x) > .40 + .05 * math.sin(y * 17), least=.015, above=.3); m.drift(.1, .5, .10, M=at(-.58, 0), way=(0, -1)); m.drift(.1, .5, .10, M=at(.58, 0), way=(0, -1)); return m.shade(.5, 64)


def woodpile():
    """Firewood for the winter along the wall, a board on top of it, and snow on that. It faces away from the wall."""
    m = Model('hutwood'); r = .078; rows = 7
    for s in (-1, 1): m.box(at(s * 1.06, .22, .52, ry=90), (1.25, .07, .07), 'wood', tint=(.42, .36, .31))
    for j in range(rows):
        n = 13 - (j % 2)
        for i in range(n):
            x = (i - (n - 1) / 2) * r * 1.99 + luck(-.008, .008); z = .05 + r * .95 + j * r * 1.74 + luck(-.006, .006); q = luck(.80, 1.04) * r; d = luck(-.035, .035); k = 7; M = at(x, .22 + d, z, rx=90, ry=0) @ at(rz=luck(0, 360)); part = luck() < .55
            t = np.array([.78, .74, .70]) * luck(.7, 1.15); pts, nrm = circle(q, k)
            if part: pts = pts * np.where(pts[:, 1:] > .25 * q, .0, 1) + np.where(pts[:, 1:] > .25 * q, np.array([[0, .25 * q]]), 0) + np.where(pts[:, 1:] > .25 * q, pts * [[1, 0]], 0)  # split in two
            m.sweep((pts, nrm), [(0, 0, -.19), (0, 0, .19)], 'bark', caps=(False, False), M=M, tint=t); e = f'end{1 + int(luck(0, 3.99))}'; u0, v0, u1, v1 = bit(e, 3); f = pts / q * .5
            m.add(np.concatenate([pts, np.full((k, 1), -.19)], 1), [(0, 0, -1)] * k, np.stack([(u0 + u1) / 2 + f[:, 0] * (u1 - u0), (v0 + v1) / 2 - f[:, 1] * (v1 - v0)], -1), _fill_fan(k), 'bits', M=M, tint=t * 1.25, meters=False)
    top = .05 + r * .95 + (rows - 1) * r * 1.74 + r
    for i in range(3): m.box(at(luck(-.03, .03), .08 + i * .165, top + .03 - i * .02, rx=-7), (2.45, .16, .022), 'wood', cuts=4, tint=(.45, .40, .36))
    m.snow(deep=.24, step=.04, faces=1300, above=.9, hang=.35); m.icicles((-1.15, .50, top - .02), (1.15, .50, top - .02), every=.12, long=(.03, .16), thick=.008, skip=.5); return m.shade(.5, 72)


def _fill_fan(k): return [(0, i, i + 1) for i in range(1, k - 1)]


def ski(m, M, tint, long=1.76, tail=True):
    """One ski, standing on its tail. Its base looks along y. No names on it."""
    s = np.linspace(0, 1, 15); z = s * long; y = np.where(s > .86, ((s - .86) / .14) ** 2 * .085, 0) + np.where(s < .07, ((.07 - s) / .07) ** 2 * .022, 0) + .010 * np.sin(s * math.pi)
    w = .047 + .009 * np.abs(s - .5) * 2; w = np.where(s > .90, w * np.sqrt(np.clip(1 - ((s - .90) / .101) ** 2, .02, 1)), w); t = np.where(s > .8, .0045, .0045 + .006 * np.sin(np.clip(s, 0, .8) / .8 * math.pi))
    pts, nrm = rounded(2, 2, .3); path = np.stack([z * 0, y, z], -1); G = []
    for i in range(len(s)): G.append(np.concatenate([pts * [[w[i], t[i]]] + [[0, y[i]]], np.full((len(pts), 1), z[i])], 1))
    G = np.array(G); k = len(pts); P = np.concatenate([G, G[:, :1]], 1).reshape(-1, 3); N = np.tile(np.concatenate([np.concatenate([nrm, nrm[:1]]), np.zeros((k + 1, 1))], 1), (len(s), 1)); UV = np.stack([np.repeat(z, k + 1), np.tile(np.linspace(0, .25, k + 1), len(s))], -1); a = (np.arange(len(s) - 1)[:, None] * (k + 1) + np.arange(k)[None]).ravel(); T = np.concatenate([np.stack([a, a + 1, a + k + 1], -1), np.stack([a + 1, a + k + 2, a + k + 1], -1)]); base = np.where(N[:, 1:2] > .5, .018, 1)
    m.add(P, N, UV, T, 'plastic', tint=np.array(tint) * base + .004, M=M)
    for zz, h in ((.62, .05), (.90, .035)): m.box(M @ at(0, -.018 - h / 2, zz, ry=90), (.13, h, .075), 'plastic', edge=.010, tint=(.025, .026, .03))


def skis():
    """What leans on the wall beside the window: two pairs of skis, poles and the shovel. The wall is at y = 0."""
    m = Model('hutskis'); lean = 9.5
    for x, c, l in ((-.30, (.30, .035, .025), 1.78), (-.19, (.30, .035, .025), 1.78), (.10, (.10, .12, .14), 1.70), (.215, (.10, .12, .14), 1.70)): ski(m, at(x, .34, -.06, rx=lean, rz=luck(-7, 7)) @ at(ry=luck(-2.2, 2.2)), c, l)
    for x, y in ((-.43, .25), (-.40, .30)):
        M = at(x, y, -.05, rx=10, ry=luck(-3, 3)); m.tube([(M @ [0, 0, 0, 1])[:3], (M @ [0, 0, 1.06, 1])[:3]], .0075, 'zinc', 6, tint=(.34, .34, .36)); m.tube([(M @ [0, 0, 1.02, 1])[:3], (M @ [0, 0, 1.20, 1])[:3]], .016, 'plastic', 8, tint=(.02, .02, .022)); m.turned(M, [(.008, .07), (.048, .075), (.045, .09), (.008, .095)], 'plastic', 10, tint=(.03, .03, .032))
    M = at(.56, .42, -.10, rx=13, rz=6)  # a snow shovel: bent sheet of aluminum, a wooden handle worn by gloves
    m.tube([(M @ [0, 0, z, 1])[:3] for z in (.30, .8, 1.38)], .016, 'wood', 8, tint=(.95, .78, .58)); m.tube([(M @ [x, 0, 1.40 + (.0 if abs(x) > .05 else .0), 1])[:3] for x in (-.065, .065)], .015, 'wood', 8, tint=(.85, .7, .5)); G = [[(x, -.045 * math.cos(x * 7.5) + .05 * (1 - v) ** 2 + .02, v * .36) for x in np.linspace(-.20, .20, 9)] for v in np.linspace(0, 1, 5)]; m.net(G, 'zinc', M=M, both=True, tint=(.72, .73, .75)); m.turned(M @ at(0, -.018, 0), [(.024, .26), (.022, .44), (.016, .45)], 'zinc', 8, tint=(.6, .6, .6))
    m.drift(.12, .5, .11, M=at(-.05, .36), way=(0, -1)); m.drift(.1, .4, .12, M=at(.56, .44), way=(0, -1)); return m.shade(.5, 64)


if __name__ == '__main__':
    which = sys.argv[3].split(',') if len(sys.argv) > 3 else None; begin(21); make = dict(hut=hut, hutstep=step, hutbench=bench, hutwood=woodpile, hutskis=skis); done = {}
    for n, f in make.items():
        if which is None or n in which: seed(100 + len(n)); done[n] = f()
    if which is None: write('things_hut', list(done.values()), sys.argv[1])
    for n, m in done.items(): print(n, m.count)
    if len(sys.argv) > 2 and sys.argv[2] != '-':
        put = dict(hut=at(0, 0, .50), hutstep=at(-.70, FRONT + .04, 0), hutbench=at(.95, FRONT + .30, 0), hutwood=at(SIDE + .06, -1.35, .1, rz=-90), hutskis=at(1.72, FRONT + .03, 0))
        preview([(m, put[n]) for n, m in done.items()], sys.argv[2], cam=(5.2, 7.4, 1.9), to=(.35, 1.0, 1.75), lens=42, size=(1000, 720), samples=20, sun=(20, 9), power=3.0)
