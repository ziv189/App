# What you recognize the zones by from far away: the giant tap over Deep Sink, the coffee pot that steams beside The Roast,
# the seven numbered boards of Seven Courses, and the masts of the four gates.
#
#   python art/things_marks.py <folder for the game> [picture to look at] [which one]

import sys
from things_kit import *
from things_arena import words, CREAM, TOMATO, MUSTARD, ENAMEL, WOOD

CHROME = dict(tint=(.9, .9, .92), wear=1.0)      # the sheet of steel that is slid on, without any paint
INK = (.020, .022, .030)


def curve(points, n=6):
    """A smooth line through points."""
    p = np.asarray(points, float); q = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]]); out = []
    for i in range(1, len(q) - 2):
        for t in np.arange(n) / n: a, b, c, d = q[i - 1:i + 3]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])


def tap():
    """An old kitchen tap, 16 m tall. It stands at 0, its spout reaches 13 m to the right, 13 m up, and its mouth is 9.9 m over the snow."""
    m = Model('tap')
    m.turned(at(), [(1.55, -1.5), (1.55, .0), (1.42, .30), (1.05, .46), (.92, .62), (.88, 1.2), (.84, 4), (.84, 9.6), (.90, 10.2), (1.06, 10.7), (1.12, 11.6), (1.16, 12.6), (1.10, 13.6), (.94, 14.2), (.80, 14.35), (.80, 14.6), (.40, 14.72), (.30, 14.9), (.30, 15.3)], 'slide', 24, **CHROME)
    for z in (4.0, 9.55): m.turned(at(0, 0, z), [(.84, -.10), (.93, -.07), (.95, 0), (.93, .07), (.84, .10)], 'slide', 24, **CHROME)
    m.turned(at(0, 0, 14.28), [(1.0, -.12), (1.0, .12)], 'slide', 6, smooth=10, **CHROME)  # the nut
    # a cross for a handle, with a button of white china
    for a in range(4):
        M = at(0, 0, 15.45, rz=a * 90 + 18) @ at(ry=90); m.turned(M, [(.20, .1), (.17, .7), (.15, 1.5), (.20, 2.0), (.34, 2.25), (.38, 2.5), (.33, 2.75), (.16, 2.9), (0, 2.94)], 'slide', 10, **CHROME)
    m.turned(at(0, 0, 15.45), [(.52, -.30), (.60, -.12), (.60, .18), (.52, .28)], 'slide', 18, **CHROME); m.turned(at(0, 0, 15.45), [(.50, .26), (.46, .36), (.22, .42), (0, .43)], 'plastic', 18, tint=(.82, .82, .80)); m.turned(at(0, 0, 15.45), [(.20, .424), (.10, .44), (0, .442)], 'paint', 12, tint=TOMATO, wear=.1)
    # the spout: out, a little up, and over in a wide bend
    p = curve([(.6, 0, 12.1), (2.2, 0, 12.25), (5.0, 0, 12.75), (8.2, 0, 13.12), (10.8, 0, 13.05), (12.4, 0, 12.35), (12.98, 0, 11.2), (13.0, 0, 10.35)], 5); k = np.linspace(0, 1, len(p)); m.tube(p, 1, 'slide', 18, scale=.62 - .14 * k, caps=(False, False), up=(0, 1, 0), **CHROME)
    m.turned(at(1.1, 0, 12.15, ry=86), [(.62, -.2), (.80, -.05), (.80, .12), (.64, .25)], 'slide', 20, **CHROME)
    m.turned(at(13.0, 0, 10.35), [(.48, .1), (.58, .02), (.60, -.18), (.60, -.38), (.54, -.45), (.46, -.45)], 'slide', 18, **CHROME); m.turned(at(13.0, 0, 9.95), [(.46, .0), (0, .03)], 'paint', 14, tint=(.01, .01, .012), wear=.02)
    # the drop that froze before it fell, and the ones along the spout
    u0, v0, u1, v1 = bit('ice', 8)
    def ice(x, y, z, long, r):
        kk = np.linspace(0, 1, 9); rr = r * (1 - kk) ** .75 * (1 + .18 * np.sin(kk * 17 + x)) + .008; path = np.stack([x + .04 * np.sin(kk * 5 + x), y + .03 * np.cos(kk * 4), z - kk * long], -1); q = m.sweep(circle(1, 9), path, 'bits', scale=rr, caps=(False, False), tint=(.88, .95, 1), flag='ice'); uv = q['UV']; q['UV'] = np.stack([u0 + (uv[:, 0] * .4 % 1) * (u1 - u0), v0 + (uv[:, 1] * 1.3 % 1) * (v1 - v0)], -1)
    ice(13.0, 0, 9.98, 2.5, .27); ice(13.28, .1, 9.95, 1.1, .12); ice(12.72, -.16, 9.95, .8, .11)
    for i in range(15): j = int(4 + i * (len(p) - 14) / 15); ice(p[j][0] + luck(-.2, .2), luck(-.1, .1), p[j][2] - .50, luck(.25, 1.0), luck(.05, .09))
    m.cap(p[2:-9], .60 - .14 * k[2:-9], deep=.26, wide=62, cols=7, hold=.35); m.snow(deep=.34, step=.11, faces=700, above=14.0, hang=.25, least=.05)
    for q in m.rows:  # the middle of that sheet is where the steel is polished. Everything of a tap is
        if q['sheet'] == 'slide': q['UV'][:, 1] = .5 + .03 * np.sin(q['UV'][:, 1] * 2.3); q['UV'][:, 0] *= .25
    for z0, z1 in ((.6, 9.5),): m.plaster([(0, 0, z0), (0, 0, (z0 + z1) / 2), (0, 0, z1)], .85, way=(-.3, -1, 0), deep=.10, rows=22, cols=7, hold=-.35)
    m.drift(1.5, 2.6, .9, way=(.2, 1), rings=6, n=24); return m.shade(3, 56)


def pot():
    """A coffee pot of enamel, 10 m tall, blue with white dots, and chipped where it has been dropped. Its spout looks to the right."""
    m = Model('pot'); prof = [(3.05, -.9), (3.05, .0), (3.16, .12), (3.16, .30), (3.04, .44), (2.98, .9), (2.72, 3.0), (2.40, 5.2), (2.08, 7.2), (2.02, 7.6), (2.16, 7.74), (2.16, 7.95), (1.98, 8.02)]
    rim = lambda z: float(np.interp(z, [q[1] for q in prof], [q[0] for q in prof])); blue = np.array((.050, .135, .37))
    m.turned(at(), prof, 'plastic', 36, tint=blue)
    m.turned(at(), [(1.98, 8.0), (1.90, 8.25), (1.45, 8.62), (.80, 8.86), (.30, 8.95), (.24, 9.05), (.24, 9.25), (.42, 9.38), (.50, 9.62), (.42, 9.86), (.20, 9.98), (0, 10.0)], 'plastic', 30, tint=blue)
    for z, r in ((.21, 3.175), (7.85, 2.175)): m.turned(at(0, 0, z), [(r - .05, -.10), (r + .03, 0), (r - .05, .10)], 'plastic', 36, tint=INK)   # black edges
    for j, z in enumerate(np.arange(1.1, 7.2, .92)):  # dots, every row between those of the one below
        n = 15
        for i in range(n):
            a = (i + .5 * (j % 2)) / n * 2 * math.pi + luck(-.02, .02); r = rim(z) + .012
            if abs(math.atan2(math.sin(a - math.pi), math.cos(a - math.pi))) < .28 or abs(math.atan2(math.sin(a), math.cos(a))) < .30: continue
            M = at(r * math.cos(a), r * math.sin(a), z + luck(-.03, .03), rz=math.degrees(a)) @ at(ry=81.5) @ at(rz=luck(0, 90)); m.turned(M, [(luck(.18, .21), 0), (0, .006)], 'plastic', 9, tint=(.80, .80, .76))
    for a, z, s in ((2.1, .8, .5), (2.3, 1.35, .25), (4.2, .62, .42), (4.0, 6.9, .22), (1.2, 2.0, .2), (5.3, 3.9, .26), (1.9, 7.3, .3)):  # where the enamel is gone: dark iron with rust
        r = rim(z) + .018; M = at(r * math.cos(a), r * math.sin(a), z, rz=math.degrees(a)) @ at(ry=81.5); k = 9; q = [(0, 0, .006)] + [(s * luck(.55, 1) * math.cos(t), s * luck(.45, 1) * math.sin(t), 0) for t in np.arange(k) / k * 2 * math.pi]; m.add(q, [(0, 0, 1)] * (k + 1), [(x, y) for x, y, _ in q], [(0, i + 1, (i + 1) % k + 1) for i in range(k)], 'slide', M=M, tint=(.05, .03, .025), wear=.7)
    # the spout like a neck, and the handle like an ear
    p = curve([(2.2, 0, 2.2), (3.5, 0, 2.9), (4.25, 0, 4.4), (4.55, 0, 6.1), (5.25, 0, 7.45)], 5); k = np.linspace(0, 1, len(p)); m.tube(p, 1, 'plastic', 16, scale=.92 * (1 - k) ** 1.1 + .36, caps=(False, False), up=(0, 1, 0), tint=blue)
    m.turned(at(5.25, 0, 7.45, ry=34), [(.36, -.05), (.44, .02), (.42, .10), (.30, .10), (.26, -.2)], 'plastic', 16, tint=INK)
    p = curve([(-1.95, 0, 7.3), (-3.1, 0, 7.75), (-4.15, 0, 7.1), (-4.4, 0, 5.4), (-3.95, 0, 3.7), (-2.65, 0, 2.7)], 5); m.tube(p, .24, 'plastic', 10, up=(0, 1, 0), tint=INK)
    m.snow(deep=.42, step=.13, faces=1100, above=7.5, hang=.25, least=.06, keep=lambda x, y, z: x < 3.2); m.cap(p[1:12], .24, deep=.20, wide=65, cols=5, hold=.35)
    m.drift(3.0, 3.2, 1.2, way=(.2, 1), rings=7, n=30); return m.shade(3, 56)


def course():
    """Two posts and a board 3 x 3 m, 3.3 to 6.3 m up. The number comes in front of it and behind it. Evening comes from behind, so the numbers glow a little."""
    m = Model('course')
    for x in (-1.3, 1.3): m.tube([(x, 0, -.9), (x + luck(-.02, .02), 0, 3), (x, 0, 6.75)], .10, 'wood', 9, tint=(.60, .53, .46), cut=.03); m.drift(.11, .8, .18, M=at(x, 0), way=(.2, 1), rings=4, n=12)
    for s in (1, -1):
        for i in range(9): m.board(at(0, s * .10, 3.47 + i * .333, rz=0 if s > 0 else 180), 3.0 + luck(-.04, .04), .325, .05, 3, tint=np.array((.40, .25, .15)) * luck(.8, 1.1), sheet='wood')
        for z in (3.36, 6.24): m.box(at(0, s * .17, z), (3.1, .06, .16), 'wood', edge=.01, cuts=2, tint=(.34, .24, .17))
        for x in (-1.47, 1.47): m.box(at(x, s * .17, 4.8, ry=90), (2.9, .06, .16), 'wood', edge=.01, cuts=2, tint=(.34, .24, .17))
        for x in (-1.3, 1.3): m.bolt((x, s * .16, 3.6), (0, s, 0), .03); m.bolt((x, s * .16, 6.0), (0, s, 0), .03)
    m.beam((-1.3, 0, 1.0), (1.3, 0, 3.2), .05, .12, 'wood', cuts=2, tint=WOOD(.8)); m.beam((1.3, 0, 1.0), (-1.3, 0, 3.2), .05, .12, 'wood', cuts=2, tint=WOOD(.8))
    m.snow(deep=.24, step=.05, faces=420, above=6.2, hang=.35, least=.03); m.icicles((-1.45, .15, 3.28), (1.45, .15, 3.28), every=.2, long=(.05, .35), thick=.010, skip=.5); return m.shade(1.2, 48)


def digit(n):
    m = Model(f'digit{n}')
    for s in (1, -1): m.put(words(str(n), 3.3, 'plastic', .035, tint=(1, .80, .50), glow=.075), at(0, s * .165, 4.84, rz=0 if s > 0 else 180))
    return m.shade(1, 32, ground=False, dark=.2)


def gatemast():
    """Six meters of trunk with the bark off, a ball on top, and a yard the flag hangs on."""
    m = Model('gatemast'); m.tube([(0, 0, -.9), (.03, 0, 1.5), (-.02, .02, 3.5), (0, 0, 6.0)], 1, 'wood', 10, scale=[.17, .155, .135, .115], tint=(.74, .62, .50), cut=.02)
    for z in (1.1, 2.3): m.turned(at(0, 0, z), [(.158, -.07), (.166, 0), (.158, .07)], 'bits', 10, tint=(.9, .9, .9))
    m.turned(at(0, 0, 6.0), [(.05, 0), (.17, .08), (.20, .20), (.15, .33), (0, .38)], 'wood', 12, tint=(.50, .33, .20)); m.snow(deep=.10, step=.04, faces=160, above=6, least=.02); m.plaster([(0, 0, .2), (0, 0, 3), (0, 0, 5.8)], [.16, .14, .12], way=(-.3, -1, 0), deep=.03, rows=30, cols=5, hold=-.2); m.drift(.18, 1.1, .28, way=(.2, 1), rings=5, n=16); return m.shade(.8, 40)


ALL = dict(tap=tap, pot=pot, course=course, **{f'digit{n}': (lambda n=n: digit(n)) for n in range(1, 8)}, gatemast=gatemast)
VIEW = dict(tap=((9, 24, 4), (5, 0, 7.5)), pot=((7, 17, 3), (0, 0, 4.6)), course=((-3, 9, 2), (0, 0, 3.4)), gatemast=((2, 6, 2), (0, 0, 3)))

if __name__ == '__main__':
    which = sys.argv[3].split(',') if len(sys.argv) > 3 else None; begin(43); done = {}
    for i, (n, f) in enumerate(ALL.items()):
        if which is None or n in which: seed(400 + i); done[n] = f()
    if which is None: write('things_marks', list(done.values()), sys.argv[1])
    for n, m in done.items(): print(n, m.count)
    if len(sys.argv) > 2 and sys.argv[2] != '-': k = next(iter(done)) if which is None else which[0]; preview([(m, None) for m in done.values()], sys.argv[2], cam=VIEW[k][0], to=VIEW[k][1], lens=50, size=(700, 560), samples=10, sun=(300, 14))
