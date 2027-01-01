# The snow groomer that Wen parks beside the run: two wide tracks with bars of aluminum, a cab, a motor behind it, the blade
# down in front and the tiller behind, the red paint faded by many winters. Its body is as large as the simulation says:
# 5.4 m long and 2.8 m wide, its roof 3 m up, and the cab sits 1.17 m ahead of the middle.
#
#   python art/things_groomer.py <folder for the game> [picture to look at] [which one]

import sys
from things_kit import *
from things_park import ropy

PAINT = dict(tint=(.215, .034, .025), wear=.20)   # a red that had a lot of sun
INK = dict(tint=(.020, .021, .024), wear=.22)     # everything below it is black
ALU = dict(tint=(.80, .81, .83))
RUBBER = dict(tint=(.016, .016, .018))
ROD = dict(tint=(.30, .30, .31), wear=1.)         # the bright part of a hydraulic cylinder
TRACK = .98                                       # from the middle to the middle of each track
WIDE = .80                                        # of one track


def prism(m, side, half, sheet, M=None, r=.03, steps=2, sharp=32, skew=0, **look):
    """A body whose side you draw as points of (ahead, up). It is 2 * half wide and has round edges. `skew` makes it narrower at the top."""
    bm = bmesh.new(); top = max(z for _, z in side); low = min(z for _, z in side)
    at_ = lambda s: [bm.verts.new((s * (half - skew * (z - low) / max(.01, top - low)), y, z)) for y, z in side]
    a, b = at_(-1), at_(1); n = len(side); bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=steps, profile=.5, affect='EDGES', clamp_overlap=True)
    return m.solid(bm, sheet, M=M, sharp=sharp, **look)


def pane(m, points, out, **look):
    """Dark glass between four corners, with its rubber frame."""
    p = np.asarray(points, float); u0, v0, u1, v1 = bit('glass', 30); n = unit(out)
    m.add(p, [n] * 4, [(u0, v1), (u1, v1), (u1, v0), (u0, v0)], [(0, 1, 2), (0, 2, 3)], 'bits', meters=False, **{'tint': (1, 1, 1), **look})
    for i in range(4): m.beam(p[i] + n * .004, p[(i + 1) % 4] + n * .004, .030, .016, 'plastic', up=n, edge=0, **RUBBER)


def cylinder(m, a, b, r=.045, out=.45):
    """A hydraulic cylinder from a to b: a black barrel, and the bright rod that comes out of it."""
    a, b = np.asarray(a, float), np.asarray(b, float); c = a + (b - a) * (1 - out)
    m.tube([a, c], r, 'paint', 10, **INK); m.tube([c - unit(b - a) * .02, c + unit(b - a) * .03], r * 1.18, 'paint', 10, **INK); m.tube([c, b], r * .52, 'slide', 8, **ROD)
    for p in (a, b): x = unit(np.cross(unit(b - a), [0, 0, 1.])); m.tube([p - x * .06, p + x * .06], r * .8, 'zinc', 8, tint=(.5, .5, .5))


def hose(m, points, r=.014):
    """Through these points, as a soft line."""
    p = np.asarray(points, float)
    for _ in range(2): q = np.empty((2 * len(p), 3)); q[0], q[-1] = p[0], p[-1]; q[1:-1:2] = p[:-1] * .75 + p[1:] * .25; q[2:-1:2] = p[:-1] * .25 + p[1:] * .75; p = q
    m.tube(p, r, 'plastic', 5, caps=(False, False), **RUBBER)


def loop():
    """The way of a track around its wheels, in (ahead, up), in even steps."""
    wheels = [(-2.02, .50, .335), (-1.45, .345, .30), (1.62, .345, .30), (2.14, .55, .30)]  # back: driven. In front: pulled tight
    pts = []
    def arc(c, a0, a1, n=12): y, z, r = c; pts.extend([(y + (r + .035) * math.cos(a), z + (r + .035) * math.sin(a)) for a in np.linspace(math.radians(a0), math.radians(a1), n)])
    arc(wheels[3], 92, -52); arc(wheels[2], -52, -90, 5); arc(wheels[1], -90, -112, 4); arc(wheels[0], -112, -268)
    p = np.array(pts + [pts[0]]); long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); n = 66; s = np.arange(n) / n * long[-1]
    return np.stack([np.interp(s, long, p[:, i]) for i in (0, 1)], -1)


def track(m, side):
    """Belts of rubber with a bar across every 15 cm, wheels inside, and everything that holds them."""
    x0 = side * TRACK; way = loop(); n = len(way); ring = np.concatenate([way, way[:1]])
    for o in (-.27, 0, .27):  # the belts
        P = [(x0 + o, y, z) for y, z in ring]; m.sweep(outline([(-.085, 0), (.085, 0)]), P, 'plastic', caps=(False, False), up=(1, 0, 0), **RUBBER)
    for i in range(n):
        a, b = way[i], way[(i + 1) % n]; d = (b - a) / np.linalg.norm(b - a); out = np.array([d[1], -d[0]]); c = (a + b) / 2 + out * .032; k = np.eye(4)  # away from the wheels
        k[:3, 0], k[:3, 1], k[:3, 2], k[:3, 3] = (1, 0, 0), (0, *d), (0, *out), (x0, *c)
        if np.linalg.det(k[:3, :3]) < 0: k[:3, 1] *= -1
        shape = outline([(-.030, -.022), (-.014, .020), (-.006, .034), (.006, .034), (.014, .020), (.030, -.022)])
        m.sweep(shape, [(-WIDE / 2, 0, 0), (WIDE / 2, 0, 0)], 'zinc', M=k, tint=np.array([.72, .73, .75]) * luck(.86, 1.06))
    for y, z, r in [(-1.45, .345, .30), (-.68, .345, .30), (.08, .345, .30), (.85, .345, .30), (1.62, .345, .30), (2.14, .55, .30)]:
        for s in (-1, 1):  # two tires side by side. Of their rims you only see the outer one from outside and the inner one from below
            M = at(x0 + s * .135, y, z, ry=90); m.turned(M, [(r - .09, -.060), (r, -.046), (r, .046), (r - .09, .060)], 'plastic', 15, **RUBBER)
            if s == side: m.turned(M, [(r - .09, .05 * s), (r - .115, .02 * s), (.10, .02 * s), (.085, .055 * s), (0, .06 * s)], 'paint', 12, tint=(.13, .13, .128), wear=.26)
            else: m.turned(M, [(r - .09, .05 * s), (.08, .01 * s), (0, .03 * s)], 'paint', 10, tint=(.10, .10, .10), wear=.3)
    M = at(x0, -2.02, .50, ry=90); m.turned(M, [(0, -.20), (.14, -.20), (.14, .20), (0, .20)], 'paint', 14, **INK)
    for s in (-1, 1):  # the driven wheel has teeth that push the bars
        m.turned(M @ at(0, 0, s * .135), [(.0, -.02), (.27, -.02), (.27, .02), (0, .02)], 'paint', 20, tint=(.30, .28, .26), wear=.4)
        for i in range(10): m.box(M @ at(0, 0, s * .135) @ at(rz=i * 36) @ at(.30, 0, 0), (.09, .05, .038), 'paint', edge=0, tint=(.30, .28, .26), wear=.45)
    m.box(at(x0 - side * .32, 0, .47, rz=90), (3.9, .10, .17), 'paint', edge=.012, cuts=3, **INK)
    for y in (-1.45, -.68, .08, .85, 1.62): m.beam((x0 - side * .30, y + .26, .50), (x0 - side * .02, y, .345), .07, .10, 'paint', **INK)


def body(m):
    """Frame, mudguards, the deck and the motor behind the cab."""
    prism(m, [(-2.35, .52), (-2.15, .36), (1.95, .36), (2.38, .62), (2.38, .96), (-2.35, .96)], .50, 'paint', r=.025, **INK)
    for s in (-1, 1):
        x = s * (TRACK + .02)
        prism(m, [(-2.62, .93), (-2.56, 1.06), (-2.30, 1.12), (2.02, 1.12), (2.48, 1.00), (2.66, .80), (2.62, .78), (2.42, .94), (2.0, 1.06), (-2.28, 1.06), (-2.52, 1.01), (-2.58, .92)], .415, 'paint', M=at(x), r=.010, steps=1, **PAINT)
        m.box(at(s * 1.405, -.1, 1.045, rz=90), (4.3, .012, .11), 'paint', edge=.004, cuts=4, **PAINT); m.box(at(s * 1.413, -.1, 1.045, rz=90), (4.2, .004, .028), 'paint', edge=0, cuts=4, tint=(.55, .54, .50), wear=.22)
        for i in range(9): m.box(at(x, -.30 + i * .17 - .55, 1.124), (.62, .022, .006), 'zinc', edge=0, tint=(.55, .55, .56))  # so that nobody slips
    m.box(at(0, .0, 1.03, rz=90), (4.9, 1.24, .12), 'paint', edge=.012, cuts=4, **PAINT)
    # the motor under its hood: louvers at the sides, a grille at the back, and a stack
    prism(m, [(-1.90, 1.08), (-1.90, 1.60), (-1.78, 1.74), (-.22, 1.80), (-.12, 1.72), (-.12, 1.08)], .74, 'paint', r=.045, steps=2, skew=.05, **PAINT)
    for s in (-1, 1):
        for j in (0, 1):
            m.box(at(s * .742, -.66 - j * .66, 1.40, rz=90), (.52, .012, .34), 'paint', edge=.003, **INK)
            for i in range(7): m.box(at(s * .752, -.66 - j * .66, 1.265 + i * .046, rz=90) @ at(rx=-s * 28), (.47, .030, .005), 'paint', edge=0, **PAINT)
        for z, y in ((1.68, -.5), (1.68, -1.45)): m.box(at(s * .728, y, z, rz=90), (.09, .022, .03), 'zinc', edge=.004, tint=(.5, .5, .5))
    m.tile(at(0, -1.913, 1.36, rz=0), .98, .40, 'grille'); m.box(at(0, -1.91, 1.575), (1.06, .03, .03), 'paint', edge=.006, **INK); m.box(at(0, -1.91, 1.145), (1.06, .03, .03), 'paint', edge=.006, **INK)
    m.turned(at(.50, -.42, 0), [(.085, 1.70), (.085, 1.95), (.055, 1.99), (.055, 2.62), (.049, 2.62), (.049, 2.45)], 'paint', 12, tint=(.045, .038, .034), wear=.62); m.turned(at(.50, -.42, 0), [(.094, 1.74), (.094, 1.94)], 'tin', 12, tint=(.5, .5, .5))
    m.turned(at(-.46, -.36, 0), [(.0, 1.76), (.13, 1.76), (.13, 1.98), (.10, 2.02), (.10, 2.06), (.15, 2.06), (.15, 2.14), (0, 2.18)], 'plastic', 14, **RUBBER)
    # the back of the deck: a low rail, a box for tools, a rope
    for s in (-1, 1): m.tube([(s * 1.30, -2.36, 1.10), (s * 1.30, -2.36, 1.52), (s * 1.30, -2.30, 1.57), (s * 1.30, -.95, 1.57), (s * 1.30, -.89, 1.52), (s * 1.30, -.89, 1.10)], .020, 'paint', 7, **INK); m.tube([(s * 1.30, -1.62, 1.10), (s * 1.30, -1.62, 1.57)], .018, 'paint', 6, **INK)
    m.tube([(-1.30, -2.36, 1.36), (1.30, -2.36, 1.36)], .018, 'paint', 7, **INK)
    m.box(at(-1.03, -1.55, 1.27, rz=90), (.86, .40, .30), 'zinc', edge=.012, tint=(.72, .73, .75)); [m.box(at(-1.235, -1.55 + o, 1.33, rz=90), (.05, .014, .07), 'zinc', edge=.003, tint=(.45, .45, .46)) for o in (-.25, .25)]
    for k in range(3): a = np.linspace(0, 2 * math.pi, 19); m.tube(np.stack([1.02 + (.17 + .012 * k) * np.cos(a), -1.35 + (.24 + .01 * k) * np.sin(a), 1.14 + .035 * k + .006 * np.sin(a * 3 + k)], -1), .019, 'bits', 6, caps=(False, False), tint=(.95, .95, .95)); ropy(m.rows[-1])


def cab(m):
    """Glass on all sides, so that whoever drives sees the blade and the tiller."""
    y0, y1, z0, z1, h = .02, 2.06, 1.10, 2.90, 1.02  # back, front, floor, roof, half as wide
    prism(m, [(y0, z0), (y0, 1.86), (y1 + .16, 1.70), (y1 + .24, 1.40), (y1 + .12, z0)], h, 'paint', r=.05, steps=2, **PAINT)
    top = lambda y, z, s: np.array([s * (h - .035 - .085 * (z - 1.7) / 1.2), y, z])
    A0, A1, B, C0, C1 = (y1 + .10, 1.72), (y1 - .26, z1 - .06), (.98, z1 - .05), (y0 + .03, 1.86), (y0 + .07, z1 - .06)
    for s in (-1, 1):
        for p, q, w in ((A0, A1, .075), (C0, C1, .085)): m.beam(top(*p, s), top(*q, s), w, .075, 'paint', up=(s, 0, 0), edge=.014, **PAINT)
        m.beam(top(.98, 1.78, s), top(*B, s), .09, .07, 'paint', up=(s, 0, 0), edge=.012, **PAINT)
        out = (s, 0, .07); i = np.array([s * .012, 0, 0]); pane(m, [top(y0 + .10, 1.90, s) + i, top(.92, 1.845, s) + i, top(.92, z1 - .13, s) + i, top(y0 + .13, z1 - .13, s) + i], out); pane(m, [top(1.05, 1.835, s) + i, top(y1 - .0, 1.765, s) + i, top(y1 - .28, z1 - .13, s) + i, top(1.05, z1 - .13, s) + i], out)
        # the door: a seam around it, a handle, two steps and a rail to hold on to
        X = s * (h + .004)
        for a, b in (((.92, 1.80), (.92, 1.16)), ((.92, 1.16), (2.02, 1.16)), ((2.02, 1.16), (2.10, 1.66))): m.beam((X, *a), (X, *b), .012, .008, 'plastic', up=(s, 0, 0), edge=0, **RUBBER)
        m.box(at(X + s * .014, 1.06, 1.66, rz=90), (.15, .026, .035), 'plastic', edge=.008, **RUBBER); m.box(at(s * 1.30, 1.42, 1.155), (.34, .50, .03), 'zinc', edge=.006, tint=(.6, .6, .62)); m.box(at(s * 1.475, 1.42, .70), (.05, .46, .04), 'zinc', edge=.006, tint=(.6, .6, .62)); [m.beam((s * 1.475, 1.42 + o, .70), (s * 1.455, 1.42 + o, 1.14), .04, .010, 'paint', up=(0, 1, 0), edge=0, **INK) for o in (-.22, .22)]
        m.tube([(s * (h + .0), .86, 1.95), (s * (h + .07), .86, 1.97), (s * (h + .035), .86, 2.62), (s * (h - .04), .86, 2.64)], .014, 'paint', 6, **INK)
        # mirrors on their arms
        m.tube([(s * .93, 1.86, 2.62), (s * 1.28, 2.10, 2.66), (s * 1.30, 2.12, 2.14)], .012, 'paint', 6, **INK); m.box(at(s * 1.305, 2.12, 2.38, ry=90, rz=0), (.40, .20, .05), 'plastic', edge=.014, **RUBBER)
    w0, w1 = top(*A0, 1)[0] - .05, top(*A1, 1)[0] - .05; pane(m, [(-w0, y1 + .115, 1.755), (w0, y1 + .115, 1.755), (w1, y1 - .235, z1 - .12), (-w1, y1 - .235, z1 - .12)], (0, .95, .28)); pane(m, [(w0, y0 + .012, 1.92), (-w0, y0 + .012, 1.92), (-w1, y0 + .048, z1 - .13), (w1, y0 + .048, z1 - .13)], (0, -1, .03))
    for s in (-1, 1): m.beam(top(y0 + .02, z1 - .095, s), top(y1 - .20, z1 - .095, s), .07, .09, 'paint', edge=.010, **PAINT)  # what the roof lies on
    for y in (y0 + .055, y1 - .225): m.box(at(0, y, z1 - .095), (2 * w1 + .04, .06, .09), 'paint', edge=.010, **PAINT)
    for s, a in ((-1, 24), (1, 18)):  # wipers at rest
        q = np.array([s * .18, y1 + .135, 1.765]); d = np.array([math.cos(math.radians(a)) * .58, -.098, math.sin(math.radians(a)) * .58 + .12]); m.beam(q, q + d, .012, .010, 'plastic', edge=0, **RUBBER); m.beam(q + d * .35 + [0, .012, -.01], q + d * 1.12 + [0, .012, .02], .010, .018, 'plastic', edge=0, **RUBBER)
    prism(m, [(y0 - .10, z1 - .06), (y0 - .08, z1 + .02), (y0 + .1, z1 + .055), (y1 - .36, z1 + .055), (y1 - .10, z1 + .01), (y1 - .08, z1 - .06)], h - .045, 'paint', r=.025, steps=2, **PAINT)
    # lamps on the roof, a lamp that turns around when it is moving, and an antenna
    for x in (-.72, -.30, .30, .72): lamp(m, at(x, y1 - .20, z1 + .125, rx=-6))
    for x in (-.62, .62): lamp(m, at(x, y0 + .02, z1 + .125, rx=-16, rz=180))
    m.box(at(0, y1 - .24, z1 + .060), (1.80, .05, .03), 'paint', edge=.004, **INK); m.turned(at(.02, .62, z1 + .05), [(.075, 0), (.075, .035), (.058, .04), (.058, .15), (.045, .175), (0, .185)], 'bits', 14, tint=(.55, .13, .018), glow=.02); m.rows[-1]['UV'] = np.array([.44, .37]) + (m.rows[-1]['UV'] % 1) * .04
    m.tube([(-.80, .25, z1 + .03), (-.80, .25, z1 + .10), (-.83, .13, z1 + .95)], .005, 'plastic', 4, **RUBBER); m.box(at(0, y1 + .245, 1.52), (.62, .012, .18), 'paint', edge=.004, **INK)
    for s in (-1, 1): lamp(m, at(s * .74, y1 + .235, 1.53), r=.10)


def lamp(m, M, r=.085):
    m.turned(M @ at(rx=-90), [(0, -.10), (.055, -.10), (r, -.03), (r, .035), (r - .008, .038), (r - .010, .025)], 'paint', 11, **INK); m.disc(M @ at(rx=-90) @ at(0, 0, .026), r - .009, 'lamp', 11, tint=(.75, .76, .78)); m.box(M @ at(0, -.03, -r - .02), (.03, .03, .06), 'paint', edge=.004, **INK)


def blade(m):
    """Three and a half meters wide, hollow like a wave, its two wings turned forward, its teeth in the snow."""
    Y, t = 3.34, dict(tint=(.215, .034, .025), wear=.30)
    face = [(.10, .02), (.035, .12), (.0, .28), (-.015, .46), (.0, .64), (.05, .80), (.12, .92)]
    def part(M, half):
        xs = np.linspace(-half, half, max(3, int(half * 5))); G = [[(x, y, z) for x in xs] for y, z in face]; uv = np.array([[(x, z) for x in xs] for _, z in face])
        m.net(G, 'paint', M=M, uv=uv, **{**t, 'wear': .46}); m.net([[(x, y - .014, z) for x in xs] for y, z in face], 'paint', M=M, uv=uv, **t); m.rows[-1]['N'] *= -1; m.rows[-1]['T'] = m.rows[-1]['T'][:, ::-1]
        m.beam((M @ [-half, .125, .935, 1])[:3], (M @ [half, .125, .935, 1])[:3], .05, .05, 'paint', edge=.008, cuts=3, **t); m.beam((M @ [-half, .085, .045, 1])[:3], (M @ [half, .085, .045, 1])[:3], .022, .13, 'slide', edge=.004, cuts=3, tint=(.05, .05, .05), wear=.9)
        for x in np.linspace(-half + .06, half - .06, int(half * 8)): m.box(M @ at(x, .104, -.03, rx=10), (.055, .018, .11), 'slide', edge=.003, tint=(.05, .05, .05), wear=.9)
        for x in np.linspace(-half + .03, half - .03, 3 if half < .5 else 6): m.sweep(outline([(.014, .06), (.13, .10), (.17, .46), (.14, .80), (.014, .90)]), [(x - .006, 0, 0), (x + .006, 0, 0)], 'paint', M=M, up=(0, 0, 1), **t)
    part(at(0, Y), 1.18)
    for s in (-1, 1): part(at(s * 1.18, Y + .01) @ at(rz=s * 27) @ at(s * .30, 0), .295); m.tube([(s * 1.19, Y - .05, .08), (s * 1.19, Y - .05, .90)], .035, 'zinc', 8, tint=(.45, .45, .46)); cylinder(m, (s * .72, Y - .22, .60), (s * 1.44, Y + .02, .60), .034)
    m.box(at(0, Y - .17, .47), (1.7, .12, .16), 'paint', edge=.012, **INK)
    for s in (-1, 1): m.beam((s * .42, Y - .20, .46), (s * .46, 2.25, .50), .11, .13, 'paint', edge=.012, cuts=2, **INK); cylinder(m, (s * .30, 2.36, .92), (s * .36, Y - .20, .56), .045); hose(m, [(s * .22, 2.38, .86), (s * .2, 2.62, 1.02), (s * .28, 2.9, .84), (s * .5, Y - .24, .74), (s * .72, Y - .24, .68)])
    m.beam((-.45, 2.72, .48), (.45, 2.72, .48), .09, .09, 'paint', edge=.008, **INK)


def tiller(m):
    """Behind it all a roller with teeth breaks up the snow, and a mat with ribs combs the corduroy."""
    Y, t = -3.42, dict(tint=(.215, .034, .025), wear=.24); half = 1.72
    cover = [(.42, .10), (.44, .30), (.34, .47), (.12, .56), (-.14, .55), (-.36, .43), (-.48, .28)]
    prism(m, [(Y + a, b) for a, b in cover] + [(Y - .40, .26), (Y + .36, .12)], half, 'paint', r=.018, steps=1, **t)
    for s in (-1, 1): m.box(at(s * (half + .02), Y + .0, .31, rz=90), (.95, .03, .52), 'paint', edge=.008, **INK); m.turned(at(s * (half + .05), Y + .02, .24, ry=90), [(0, -.03), (.12, -.03), (.12, .03), (0, .03)], 'paint', 14, **INK); [m.bolt((s * (half + .08), Y + .02 + .08 * math.cos(a), .24 + .08 * math.sin(a)), (s, 0, 0), .011) for a in np.arange(5) * 1.257]
    m.tube([(-half, Y + .02, .17), (half, Y + .02, .17)], .10, 'slide', 12, tint=(.05, .05, .05), wear=.7)
    for i in range(44): a = i * 1.1; x = -half + .05 + i * (2 * half - .1) / 43; m.box(at(x, Y + .02, .17, rx=math.degrees(a)) @ at(0, 0, .135), (.024, .05, .09), 'slide', edge=0, skip='<', tint=(.05, .05, .05), wear=.8)
    # the combs: one wave every 10 cm, and its ends already buried
    n = 164; xs = np.linspace(-half - .05, half + .05, n); rib = lambda k: .016 * np.cos(xs * 2 * math.pi / .1055) * k
    G = [np.stack([xs, np.full(n, Y + y), z + rib(k)], -1) for y, z, k in ((-.40, .33, .2), (-.52, .22, .6), (-.68, .085, 1), (-.86, .022, 1))]; m.net(G, 'plastic', uv=np.array([[(x, r * .2) for x in xs] for r in range(4)]), both=False, tint=(.030, .031, .034)); m.rows[-1]['N'] *= np.where(m.rows[-1]['N'][:, 2:] < 0, -1, 1); fixed(m.rows[-1])
    m.box(at(0, Y - .41, .36), (2 * half + .1, .09, .035), 'zinc', edge=.005, cuts=6, tint=(.6, .6, .62)); [m.bolt((x, Y - .41, .378), (0, 0, 1), .012) for x in np.linspace(-half + .1, half - .1, 14)]
    # what it hangs on
    for s in (-1, 1): m.beam((s * .44, -2.30, .62), (s * .62, Y + .30, .52), .10, .12, 'paint', edge=.010, cuts=2, **INK); m.beam((s * .62, Y + .10, .53), (s * .62, Y + .36, .60), .16, .16, 'paint', edge=.012, **INK); cylinder(m, (s * .26, -2.36, 1.02), (s * .40, Y + .16, .64), .045); hose(m, [(s * .12, -2.36, .92), (s * .10, -2.66, 1.10), (s * .18, -2.95, .92), (s * .34, Y + .10, .66)])
    m.tube([(0, -2.30, .80), (0, Y + .12, .62)], .045, 'paint', 10, tint=(.24, .24, .235), wear=.3); m.box(at(0, Y + .02, .62), (.34, .36, .16), 'paint', edge=.02, **INK)


def fixed(row):
    """Turns triangles around that look away from where their corners are lit."""
    P, T, N = row['P'], row['T'], row['N']; g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); back = (g * N[T].sum(1)).sum(1) < 0; row['T'] = np.where(back[:, None], T[:, ::-1], T)


def groomer():
    m = Model('groomer')
    for s in (-1, 1): track(m, s)
    body(m); cab(m); blade(m); tiller(m)
    m.snow(deep=.17, step=.050, faces=3400, above=.50, hang=.28, lump=.14, least=.03, slope=48, keep=lambda x, y, z: not (abs(x) > .58 and z < .93 and -2.4 < y < 2.5))
    for a, b in (((-.98, -.09, 2.845), (-.98, 1.9, 2.845)), ((.98, -.09, 2.845), (.98, 1.9, 2.845)), ((-1.38, -2.3, .985), (-1.38, 1.9, .985)), ((1.38, -2.3, .985), (1.38, 1.9, .985))): m.icicles(a, b, every=.13, long=(.02, .17), thick=.008, skip=.55)
    return m.shade(1.0, 72)


def banks():
    """The snow that has blown against it since yesterday: along both tracks, before the blade and over the combs."""
    m = Model('groomerbank')
    def along_(points, side, high, wide, k=5):
        p = np.asarray(points, float); n = max(4, int(np.linalg.norm(p[-1] - p[0]) / .22)); z = luck(0, 99); G = []
        for j in range(n + 1):
            u = j / n; q = p[0] + (p[-1] - p[0]) * u; end = math.sqrt(max(0, 1 - abs(2 * u - 1) ** 4)); h = high * end * (1 + .55 * mnoise.noise(Vector((u * 5, z, 1)))); w = wide * (.5 + .5 * end) * (1 + .35 * mnoise.noise(Vector((u * 4, z, 7)))); G.append([(q[0] + side[0] * w * i / k, q[1] + side[1] * w * i / k, h * (1 - i / k) ** 2 - .03 * (i / k) ** 2) for i in range(k + 1)])
        m.net(np.array(G), 'snow', flag='drape'); row = m.rows[-1]; row['N'] *= np.where(row['N'][:, 2:] < 0, -1, 1); fixed(row)
    along_([(-1.34, -2.5, 0), (-1.34, 2.3, 0)], (-1, 0), .26, .85); along_([(1.34, -2.5, 0), (1.34, 2.3, 0)], (1, 0), .15, .60)
    along_([(-1.5, 3.30, 0), (1.5, 3.30, 0)], (0, 1), .34, 1.05); along_([(-1.7, -4.10, 0), (1.7, -4.10, 0)], (0, -1), .05, .5)
    return m.shade(.6, 48)


if __name__ == '__main__':
    which = sys.argv[3].split(',') if len(sys.argv) > 3 else None; begin(61); done = {}
    for n, f in dict(groomer=groomer, groomerbank=banks).items():
        if which is None or n in which: seed(300 + len(n)); done[n] = f()
    if which is None: write('things_groomer', list(done.values()), sys.argv[1])
    for n, m in done.items(): print(n, m.count)
    if len(sys.argv) > 2 and sys.argv[2] != '-':
        cams = dict(front=((-5.6, 7.0, 2.3), (0, .2, 1.25)), back=((5.4, -7.4, 2.9), (0, -.5, 1.1)), side=((-7.6, .6, 1.7), (0, .1, 1.3))); k = sys.argv[4] if len(sys.argv) > 4 else 'front'
        preview(list(done.values()), sys.argv[2], cam=cams[k][0], to=cams[k][1], lens=44, size=(1000, 640), samples=14, sun=(300, 12))
