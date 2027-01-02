# The Servants' Stairs: the front and the sides of The Kitchen, its chimney and its deck, a laundry basket and a crate.
#
#   python art/things_street.py <folder for the game> [picture to look at] [which one]
#
# The roof of The Kitchen and the floor of the deck belong to the skiing and are drawn with the ground. What is made here is
# everything around them, and nothing of it is higher than they are.

import sys
from things_kit import *
from things_hut import window, door, WARM
from things_arena import words, CREAM, TOMATO, MUSTARD, ENAMEL

OLD = lambda a=1: np.array([.50, .43, .37]) * luck(.66, 1.15) * a
HIGH, FALL, W, L = 3.11, .2309, 4.5, 8.4          # the edge of the roof over the deck, how much it rises for every meter back, half its width, how long it is


def planks(m, M, x0, x1, z0, z1, holes=(), row=.19, tint=1.):
    """Rows of boards on a wall, with room for doors and windows: (from, to, low, high)."""
    n = int(round((z1 - z0) / row)); h = (z1 - z0) / n
    for i in range(n):
        z = z0 + h * (i + .5); x = x0
        for a, b in sorted([(a, b) for a, b, c, d in holes if c < z < d]) + [(x1, x1)]:
            while a - x > .05: e = a if a - x < luck(2.2, 3.4) else x + luck(1.4, 2.4); m.board(M @ at((x + e) / 2, -.012, z, rx=1.8), e - x - .004, h + .014, .028, 1, tint=OLD(tint), ends=''); x = e
            x = b


def kitchen():
    """y = 0 is the front wall, z = 0 the floor of the deck. The light is on and it smells of soup."""
    m = Model('kitchen'); top = HIGH - .10
    planks(m, at(0, .03, 0), -W, W, -.15, top, [(-.55, .55, -.2, 2.12), (-3.55, -1.25, .88, 2.02), (1.25, 3.55, .88, 2.02)])
    door(m, at(0, .05, 0), w=.86, h=2.05); m.add([(-W, -.02, 0), (W, -.02, 0), (W, -.02, top), (-W, -.02, top)], [(0, 1, 0)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], [(0, 1, 2), (0, 2, 3)], 'paint', tint=(.02, .016, .013))
    for x in (-2.4, 2.4):  # two wide windows, each with two rooms in it, and boxes under them
        for s in (-1, 1): window(m, at(x + s * .555, .05, 1.45), w=1.02, h=.98, shutters=False, glow=1.25)
        for s in (-1, 1): m.board(at(x + s * 1.38, .06, 1.45, ry=90), 1.14, .38, .03, 1, tint=np.array(TOMATO) * 1.1); m.board(at(x + s * 1.38, .09, 1.05), .36, .07, .02, 1, tint=np.array(TOMATO) * .8); m.board(at(x + s * 1.38, .09, 1.85), .36, .07, .02, 1, tint=np.array(TOMATO) * .8)
        m.box(at(x, .20, .78), (2.2, .24, .20), 'wood', edge=.01, cuts=2, tint=(.42, .30, .2))
    # its name, carved in a long board over the door
    m.box(at(0, .10, 2.53), (4.6, .06, .50), 'wood', edge=.01, cuts=3, tint=(.36, .22, .14)); m.put(words('THE KITCHEN', .46, 'paint', .012, tint=CREAM, wear=.16), at(0, .145, 2.53))
    for x in (-1.9, 1.9): m.box(at(x * 1.34, .18, 2.53), (.05, .30, .04), 'slide', edge=0, tint=(.02, .02, .02), wear=.3); m.turned(at(x * 1.34, .33, 2.22), [(0, -.02), (.085, .0), (.10, .20), (.06, .27), (0, .31)], 'bits', 8, tint=(1, .64, .28), glow=.6)
    for x in (-W, W): m.box(at(x, .05, top / 2, ry=90), (top + .5, .20, .20), 'wood', edge=.012, cuts=2, tint=OLD(.7))
    m.box(at(0, .14, HIGH - .13), (2 * W + .5, .07, .22), 'wood', edge=.008, cuts=4, tint=OLD(.62)); m.box(at(0, .10, HIGH - .0), (2 * W + .5, .22, .03), 'tin', edge=0, tint=(.5, .42, .38))
    m.icicles((-W - .2, .20, HIGH - .02), (W + .2, .20, HIGH - .02), every=.12, long=(.08, .85), thick=.015, skip=.3)
    # both sides, until they disappear in the hill
    for s in (-1, 1):
        M = at(s * W, 0, 0, rz=-90 * s); n = 30
        for i in range(n): d0 = L * i / n; h1 = HIGH + FALL * d0 - .06; m.board(M @ at(s * (d0 + L / n / 2), .0, (h1 - 1.9) / 2, ry=90), h1 + 1.9, L / n - .006, .028, 1, tint=OLD(.86), ends='')
        a, b = np.array([s * (W + .10), .2, HIGH - .11]), np.array([s * (W + .10), -L, HIGH + FALL * L - .15]); m.beam(a, b, .06, .22, 'wood', cuts=3, tint=OLD(.62))
        window(m, M @ at(s * 2.4, .02, 1.75), w=.84, h=.62, shutters=False, glow=.9)
    # a bench along the wall, somebody's skis, and the soup of the day
    for x in (-2.4, 2.4):
        m.box(at(x, .40, .46), (2.3, .34, .05), 'wood', edge=.008, cuts=2, tint=OLD(1.3)); [m.box(at(x + t, .40, .2, ry=90), (.5, .28, .07), 'wood', edge=.006, tint=OLD(.9)) for t in (-.95, .95)]
    m.box(at(.98, .22, .62, rx=14, ry=90), (1.1, .62, .03), 'wood', edge=.006, tint=(.30, .2, .13)); m.box(at(.98, .242, .64, rx=14, ry=90), (.94, .50, .015), 'paint', edge=0, tint=(.018, .022, .020), wear=.08)
    for i, (t, h) in enumerate((('SOUP', .15), ('of the day', .085), ('leek', .12), ('again', .09))): m.put(words(t, h, 'paint', .002, tint=(.72, .72, .68), wear=.25), at(.98, .22, .62, rx=14) @ at(0, .035, .33 - i * .17))
    for i in range(3): x = -.86 - i * .09; m.beam((x, .32, -.0), (x + .03, .08, 1.72), .012, .085, 'plastic', up=(0, 1, 0), edge=0, cuts=2, tint=(TOMATO, MUSTARD, ENAMEL)[i])
    return m.shade(1.4, 64)


def deck():
    """What you see of the deck from below: y = 0 is its front edge, its floor z = 0, 11.6 m wide and 6 m deep, standing 1.3 m over the snow."""
    m = Model('deck'); X = 5.8
    for x in np.linspace(-X + .1, X - .1, 8): m.box(at(x, -.14, -1.1, ry=90), (2.0, .16, .16), 'wood', edge=.01, tint=OLD(.8))
    m.box(at(0, .0, -.13), (2 * X + .04, .06, .22), 'wood', edge=.008, cuts=4, tint=OLD(.9))
    for i in range(3): m.board(at(0, -.05, -.42 - i * .34), 2 * X, .15, .026, 4, tint=OLD(.95))
    m.add([(-X, -1.0, -2), (X, -1.0, -2), (X, -1.0, -.05), (-X, -1.0, -.05)], [(0, 1, 0)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], [(0, 1, 2), (0, 2, 3)], 'paint', tint=(.02, .018, .016))
    for s in (-1, 1):
        m.box(at(s * X, -3.0, -.13, rz=90), (6.0, .06, .22), 'wood', edge=.008, cuts=3, tint=OLD(.9)); [m.board(at(s * (X - .05), -3, -.42 - i * .34, rz=-90 * s), 6.0, .15, .026, 2, tint=OLD(.95)) for i in range(3)]; [m.box(at(s * (X - .14), y, -1.1, ry=90), (2.0, .16, .16), 'wood', edge=.01, tint=OLD(.8)) for y in (-2, -4, -5.8)]
    m.icicles((-X, .03, -.22), (X, .03, -.22), every=.16, long=(.05, .5), thick=.012, skip=.4); return m.shade(1.2, 48, low=-1.2)


def chimney():
    """Stones and mortar, 90 x 90 cm, 6 m high, with an iron hood."""
    m = Model('kchimney'); z = -.9; H = 5.55
    while z < H:
        h = luck(.36, .50)
        for turn in range(4):
            M = at(rz=turn * 90); x = -.45; 
            while x < .44: w = min(luck(.34, .7), .45 - x); w = .45 - x if .45 - x - w < .12 else w; m.box(M @ at(x + w / 2, .40 + luck(0, .035), z + h / 2), (w - .02, .12, h - .02), 'stone', edge=.022, tint=np.array([.80, .74, .68]) * luck(.7, 1.1)); x += w
        z += h
    m.box(at(0, 0, (H - .9) / 2, ry=90), (H + .9, .78, .78), 'stone', edge=0, tint=(.40, .37, .34)); m.box(at(0, 0, H + .07), (1.16, 1.16, .14), 'stone', edge=.03, tint=(.72, .70, .68))
    for s in (-1, 1): [m.box(at(s * .36, t * .36, H + .28, ry=90), (.34, .05, .05), 'slide', edge=0, tint=(.03, .03, .03), wear=.5) for t in (-1, 1)]
    m.box(at(0, 0, H + .47), (1.0, 1.0, .03), 'slide', edge=0, tint=(.04, .035, .03), wear=.55); m.snow(deep=.22, step=.06, faces=260, above=4, hang=.25, least=.03); m.drift(.6, 1.0, .5, way=(0, -1), rings=5, n=16); return m.shade(1, 48)


def basket():
    """A laundry basket 2 x 1.1 m with its lid, hip high, woven out of willow. z = 0 is the snow."""
    m = Model('basket'); A, B = 1.0, .55
    def ring(k, z, o=0): a = np.linspace(0, 2 * math.pi, 25); q = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .35, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .35; return np.stack([q[0] * (A * k + o), q[1] * (B * k + o), np.full(25, z)], -1)
    for i in range(7): z = -.02 + i * .078; m.tube(ring(.90 + .1 * i / 6, z, .012 * (i % 2)), .042, 'wood', 5, caps=(False, False), tint=np.array([.78, .52, .30]) * luck(.8, 1.1))
    m.tube(ring(1.0, .545, .02), .030, 'bits', 5, caps=(False, False), tint=(.9, .72, .5))
    for i in range(6): m.box(at(-.83 + i * .333, 0, .535, rz=90), (1.06, .30, .03), 'wood', edge=.006, tint=np.array([.72, .5, .32]) * luck(.8, 1.1))
    for s in (-1, 1): a = np.linspace(0, math.pi, 8); m.tube(np.stack([s * (A + .02 + .10 * np.sin(a)), .20 * np.cos(a), .42 + .0 * a], -1), .022, 'bits', 5, tint=(.9, .72, .5))
    m.drift(.75, .7, .18, way=(0, 1), rings=4, n=16); return m.shade(.5, 48)


def crate():
    """A short fat crate: a cracker. 2 x 1.1 m, 55 cm over the snow."""
    m = Model('crate')
    for s in (-1, 1):
        for i in range(3): m.board(at(0, s * .53, .07 + i * .185, rz=0 if s > 0 else 180), 2.0, .17, .03, 2, tint=OLD(1.3)); m.board(at(s * .98, 0, .07 + i * .185, rz=-90 * s), 1.06, .17, .03, 1, tint=OLD(1.3))
        for x in (-.8, 0, .8): m.box(at(x, s * .575, .25, ry=90), (.56, .10, .03), 'wood', edge=.004, tint=OLD(.9))
    for i in range(6): m.box(at(-.83 + i * .333, 0, .535, rz=90), (1.1, .31, .03), 'wood', edge=.006, tint=np.array([.85, .66, .42]) * luck(.8, 1.1))
    m.drift(.75, .7, .18, way=(0, 1), rings=4, n=16); return m.shade(.5, 48)


ALL = dict(kitchen=kitchen, deck=deck, chimney=chimney, basket=basket, crate=crate)
VIEW = dict(kitchen=((-3.5, 9.5, 1.9), (0, 0, 1.5)), deck=((-4, 9, 1), (0, 0, -.5)), chimney=((2, 6, 4), (0, 0, 3.5)), basket=((1, 3, 1.5), (0, 0, .2)), crate=((1, 3, 1.5), (0, 0, .2)))

if __name__ == '__main__':
    which = sys.argv[3].split(',') if len(sys.argv) > 3 else None; begin(53); done = {}
    for i, (n, f) in enumerate(ALL.items()):
        if which is None or n in which: seed(600 + i); done[n] = f()
    if which is None: write('things_street', list(done.values()), sys.argv[1])
    for n, m in done.items(): print(n, m.count)
    if len(sys.argv) > 2 and sys.argv[2] != '-': k = next(iter(done)) if which is None else which[0]; preview([(m, None) for m in done.values()], sys.argv[2], cam=VIEW[k][0], to=VIEW[k][1], lens=55, size=(800, 480), samples=10, sun=(240, 8))
