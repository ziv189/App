# The Woodshed: what people made out of trees up there. The big marten and the small ones, the front of the woodcutter's hut,
# the hollow trunks, the great stump, stacks of split logs, the trestles of the bridge, the tree house and the outhouse.
#
#   python art/things_wood.py <folder for the game> [picture to look at] [which one]

import sys
from things_kit import *
from things_hut import window, door, WARM

OLD = lambda a=1: np.array([.50, .44, .385]) * luck(.62, 1.15) * a
SPLIT = lambda: np.array([.95, .78, .58]) * luck(.62, 1.05)


def ends(m, M, r, k=None):
    """The cut end of a log, with its rings, facing z."""
    m.disc(M, r, f'end{k or 1 + int(luck(0, 3.99))}', 8, tint=np.array([1, .92, .80]) * luck(.7, 1.05))


def marten(name='marten', faces=3400, cell=.085):
    """Carved with a chainsaw out of one trunk: it sits up on its stump, paws on its chest, and looks along y, a bit to one side. 6 m tall."""
    mb = bpy.data.metaballs.new('m'); mb.resolution = mb.render_resolution = .16; mb.threshold = .35; o = bpy.data.objects.new('m', mb); bpy.context.scene.collection.objects.link(o)
    def ball(p, r, s=(1, 1, 1), rot=(0, 0, 0), hard=2.0, minus=False):
        e = mb.elements.new(type='ELLIPSOID'); e.co = p; e.radius = r * 1.38; e.size_x, e.size_y, e.size_z = s; e.stiffness = hard; e.rotation = Matrix((at(*([0] * 3), *rot))[:3, :3].tolist()).to_quaternion(); e.use_negative = minus
    # belly, back, chest, a long neck
    ball((0, -.10, 1.55), .78, (1, .92, 1.15)); ball((0, .02, 2.35), .66, (.95, .85, 1.1)); ball((0, .08, 3.15), .58, (1.0, .85, 1.05)); ball((.02, .05, 3.95), .44, (.95, .92, 1.2)); ball((.04, .06, 4.55), .42, (.95, .95, 1.1))
    # a flat head with a pointed nose, turned to its left
    H = at(.06, .10, 5.05, rz=-16, rx=-6); h = lambda *p: (H @ [*p, 1])[:3]
    ball(h(0, .0, .02), .50, (1.05, 1.05, .78)); ball(h(0, .46, -.10), .30, (.85, 1.15, .75)); ball(h(0, .74, -.14), .17, (.9, 1.1, .8)); ball(h(-.25, .26, -.13), .20); ball(h(.25, .26, -.13), .20)
    for s in (-1, 1): ball(h(s * .40, -.10, .42), .215, (1.0, .45, 1.15), (0, s * 16, 0), 4)
    # haunches, feet, arms with paws before the chest
    for s in (-1, 1):
        ball((s * .58, .12, 1.20), .55, (.72, 1.15, 1.0)); ball((s * .50, .66, .70), .30, (.75, 1.5, .55)); ball((s * .62, .15, 3.02), .25, (.8, .9, 1.1)); ball((s * .58, .42, 2.66), .20, (.8, 1, 1.2)); ball((s * .40, .66, 2.58), .18, (.9, 1, .9)); ball((s * .20, .74, 2.70), .19, (.9, 1, .9))
    # a thick tail around the stump
    for i in range(9): a = math.radians(-100 + i * 23); ball((1.02 * math.cos(a) * (1 - .01 * i), 1.00 * math.sin(a), .78 - .03 * i), .30 - .012 * abs(i - 4), (1.1, 1.1, .9))
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); bm = bmesh.new(); bm.from_mesh(me); off = Vector((3, 7, 1)); bm.normal_update()
    for v in bm.verts:  # the saw leaves flutes that run down the fur
        c = v.co; a = math.atan2(c.y, c.x); v.co = c + v.normal * (.030 * math.sin(a * 15 + 2.2 * mnoise.noise(Vector((c.x, c.y, c.z * .9)) + off) * 2 + c.z * 1.1) * min(1, max(.15, (4.9 - c.z))) + .045 * mnoise.noise(c * 2.1 + off))
    me2 = bpy.data.meshes.new('s'); bm.to_mesh(me2); have = len(bm.faces) * 2; bm.free(); o = bpy.data.objects.new('s', me2); bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, faces / have); m = Model(name); row = m.solid(o, 'wood', sharp=28, tint=(.86, .56, .34)); bpy.data.objects.remove(o)
    tree = BVHTree.FromPolygons(row['P'].tolist(), row['T'].tolist()); z = row['P'][:, 2]; row['tint'] *= (.78 + .22 * np.clip((z - .9) / 3.5, 0, 1) + .14 * np.sin(z * 7 + row['P'][:, 0] * 5) * .5)[:, None]
    m.repaint(row, lambda c: (np.abs(c[:, 0] - .04) < .30 - .06 * np.abs(c[:, 2] - 3.6)) & (c[:, 1] > .30) & (c[:, 2] > 2.85) & (c[:, 2] < 4.55), (1.0, .84, .60))  # the light bib every marten has
    m.repaint(row, lambda c: ((c - H[:3, 3]) @ H[:3, 2] < -.06) & ((c - H[:3, 3]) @ H[:3, 1] > .22) & (c[:, 2] > 4.5), (1.0, .84, .60))  # and its chin
    def on(way, z=0., y=.1):
        """Where the head ends if you go out from its middle this way, and the way out."""
        d = Vector((H[:3, :3] @ unit(way)).tolist()); c = Vector(h(0, y, z)); hit = tree.ray_cast(c + d * 1.5, -d)[0] or c + d * .4; M = np.eye(4); M[:3, 3] = np.array(hit); return M, np.array(d)
    for s in (-1, 1):  # eyes and a nose, burned in, and a small light in each eye
        M, d = on((s * .82, .62, .22), .03, .18); m.stone(M, (.17, .17, .19), 2, .02, 'paint', tint=(.008, .007, .007), wear=.02); G = M.copy(); G[:3, 3] += d * .075 + H[:3, :3] @ np.array([0, .02, .045]); m.stone(G, (.045, .04, .045), 1, 0, 'plastic', tint=(.95, .9, .8))
        brow = [on((s * x, y, z), .03, .18)[0][:3, 3] for x, y, z in ((.55, .85, .42), (.80, .62, .46), (.98, .30, .40))]; m.tube(brow, 1, 'wood', 5, scale=[.03, .055, .03], tint=(.42, .24, .13))
        m.turned(H @ at(s * .40, -.050, .46, rx=-80), [(.13, .0), (0, -.05)], 'paint', 8, tint=(.05, .025, .015), wear=.1)
        M, d = on((s * .42, 1, -.18), -.10, .55); m.tube([on((s * a, b, c), -.12, .45)[0][:3, 3] for a, b, c in ((.02, 1, -.42), (.30, .95, -.36), (.62, .78, -.20), (.80, .55, -.02))], 1, 'paint', 4, scale=[.012, .020, .020, .010], tint=(.03, .016, .010), wear=.05)   # a bit sly
    M, d = on((0, 1, -.02), -.10, .55); M[:3, 3] += d * .01; m.stone(M, (.23, .17, .17), 2, .05, 'paint', tint=(.010, .009, .009), wear=.02)
    for s in (-1, 1):  # claws
        for i in range(3): p0 = np.array([s * (.13 + i * .075), .90, 2.66 - .02 * i]); m.tube([p0, p0 + [0, .05, -.10], p0 + [0, .03, -.17]], 1, 'paint', 4, scale=[.03, .025, .008], tint=(.03, .02, .015), wear=.1)
    # the stump it sits on still has its bark
    m.tube([(0, 0, -2.4), (.02, 0, .03), (0, .02, .5), (0, 0, .72)], 1, 'bark', 16, scale=[1.75, 1.22, 1.08, 1.06], caps=(False, False)); m.disc(at(0, 0, .72), 1.05, 'end2', 16, tint=(.9, .78, .6))
    m.snow(deep=.24, step=.075, faces=1100 if faces > 2000 else 200, above=.3, hang=.2, least=.04, slope=46, keep=lambda x, y, z: z < 4.4 or (H[:3, :3].T @ (np.array([x, y, z]) - H[:3, 3]))[1] < .16); m.drift(1.15, 1.5, .55, way=(.2, 1), rings=6, n=20); return m.shade(2, 64)


def hutfront():
    """The front of the woodcutter's hut, under the edge of its roof: y = 0 is the edge, 6 m wide, its eaves 2 m over the snow. Everything else of it lies in the hill."""
    m = Model('hutfront'); W = 3.0; y0 = -.55; T = 2.02
    for i in range(11):  # round logs, crossed at the corners
        z = .10 + i * .185
        for a, b in ((-W - .25, -1.42), (-.42, .55), (1.55, W + .25)) if .1 < z < 1.95 else ((-W - .25, W + .25),):
            m.tube([(a, y0 + luck(-.01, .01), z), ((a + b) / 2, y0 + luck(-.015, .015), z), (b, y0, z)], .100, 'wood', 7, tint=OLD(.9), caps=(False, False)); [ends(m, at(x, y0, z, ry=90 * s), .10) for x, s in ((a, -1), (b, 1)) if abs(x) > W]
    for s in (-1, 1):
        for i in range(10): z = .19 + i * .185; m.tube([(s * W, y0 + .32, z), (s * W, y0 - 2.2, z)], .098, 'wood', 7, tint=OLD(.85), caps=(False, False)); ends(m, at(s * W, y0 + .32, z, rx=-90), .098)
    m.add([(-W, y0 - .06, 0), (W, y0 - .06, 0), (W, y0 - .06, T), (-W, y0 - .06, T)], [(0, 1, 0)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], [(0, 1, 2), (0, 2, 3)], 'paint', tint=(.02, .016, .013))
    door(m, at(-.92, y0 + .06, 0), w=.86, h=1.72); window(m, at(1.05, y0 + .06, 1.16), w=.80, h=.56, glow=1.1)
    # the edge of the roof: rafters, a board, old tin that stands out, and ice
    for i in range(8): x = -W + .12 + i * (2 * W - .24) / 7; m.tube([(x, y0 - .4, T + .02), (x, -.06, T - .06)], .07, 'wood', 7, tint=OLD(.8), caps=(False, True))
    m.box(at(0, -.03, T - .01), (2 * W + .34, .05, .20), 'wood', edge=.008, cuts=4, tint=OLD(.8)); xs = np.linspace(-W - .2, W + .2, 97); w = .02 * np.sin(xs / .152 * 2 * math.pi); m.net([[(x, yy, T + .115 + ww) for x, ww in zip(xs, w)] for yy in (-.7, .03)], 'zinc', both=True, tint=(.55, .48, .45))
    m.icicles((-W - .1, .0, T + .09), (W + .1, .0, T + .09), every=.13, long=(.07, .75), thick=.014, skip=.3)
    for s in (-1, 1):  # the sides of the roof, where snow hangs over it
        m.box(at(s * (W + .12), -3.3, T + .34, rz=90, ry=0) @ at(ry=4.8), (6.8, .05, .22), 'wood', edge=.008, cuts=4, tint=OLD(.75))
    # a lamp beside the door, wood against the wall, an axe in a block
    m.box(at(-1.72, y0 + .22, 1.62), (.05, .26, .04), 'slide', edge=0, tint=(.02, .02, .02), wear=.3); m.turned(at(-1.72, y0 + .32, 1.40), [(.0, -.02), (.075, .0), (.085, .17), (.05, .22), (0, .25)], 'bits', 8, tint=(1, .62, .26), glow=.55)
    for i in range(3):
        for j in range(9 - i): r = .075; x = 1.75 + (j + .5 * i) * .15; x < W + .2 and (m.tube([(x, y0 + .12, .05 + i * .135), (x, y0 + .52, .05 + i * .135)], r, 'bark', 6, caps=(False, False)), ends(m, at(x, y0 + .52, .05 + i * .135, rx=-90), r))
    m.tube([(.25, .75, -.3), (.25, .75, .48)], .24, 'bark', 11, caps=(False, False)); ends(m, at(.25, .75, .48), .24, 3); m.tube([(.22, .78, .50), (.42, 1.02, 1.05)], .018, 'wood', 6, tint=(.9, .7, .45)); m.box(at(.20, .75, .52, rz=40, ry=-25), (.22, .03, .13), 'slide', edge=.006, tint=(.02, .02, .02), wear=.9)
    G = np.array([[(x, -.35 + y * 1.3, (.34 * (1 - y) ** 1.6) * (1 if abs(x + .92) > .55 else .25) * (1 + .3 * mnoise.noise(Vector((x * 1.4, y, 2)))) - .03) for x in np.linspace(-W - .3, W + .3, 25)] for y in (0, .25, .55, 1)]); m.net(G, 'snow', flag='drape')
    return m.shade(1.2, 56)


def hollow():
    """What closes over you in a hollow trunk, 18 m long: inside 4.4 m wide and 3.3 m high. Its walls below 1.15 m belong to the skiing. y goes through it."""
    m = Model('hollow'); n, k = 15, 13; L = 9.0; o = Vector((5, 2, 9)); a = np.radians(np.linspace(-24, 204, k)); wob = lambda u, y, s: s * mnoise.noise(Vector((math.cos(u) * 1.6, math.sin(u) * 1.6, y * .34)) + o)
    ys = np.linspace(-L, L, n); jag = lambda u, e: .55 * mnoise.noise(Vector((u * 3.1, e * 7.0, .3)) + o) + .30 * mnoise.noise(Vector((u * 9, e * 5.0, .7)) + o)
    Y = lambda y, u: y + (jag(u, 1) if y > L - .1 else -jag(u, -1) if y < -L + .1 else 0)
    inner = np.array([[((2.26 + wob(u, y, .16)) * math.cos(u), Y(y, u), 1.28 + (1.95 + wob(u, y, .20)) * math.sin(u)) for u in a] for y in ys]); outer = np.array([[((2.66 + wob(u + 1, y, .34)) * math.cos(u), Y(y, u), 1.28 + (2.36 + wob(u + 1, y, .36)) * math.sin(u)) for u in a] for y in ys])
    IN = m.net(inner, 'wood', tint=(.66, .38, .19), uv=np.array([[(y, u * 2.1) for u in a] for y in ys])); m.net(outer[::-1], 'bark', tint=(.92, .86, .80), uv=np.array([[(y, u * 2.5) for u in a] for y in ys[::-1]]))
    for e in (0, -1):  # the broken edge, light new wood in between
        q = np.stack([inner[e], outer[e]]); m.net(q if e else q[::-1], 'wood', tint=(.88, .66, .44))
    for s in (-1, 1): G = np.array([[(s * (2.45 + .1 * r), y, 1.0 - .55 * r + .1 * mnoise.noise(Vector((y, r, s)))) for y in ys] for r in (0, 1, 2)]); m.net(G if s < 0 else G[::-1], 'bark', both=True, tint=(.8, .74, .68))
    for i in range(7):  # stubs of branches
        y, u = -L + 1.3 + i * 2.6 + luck(-.5, .5), luck(.5, 2.6); d = np.array([math.cos(u), 0, math.sin(u)]); p = d * [2.5, 0, 2.2] + [0, y, 1.28]; l = luck(.4, 1.3); m.tube([p, p + d * l * .6 + [0, luck(-.2, .2), 0], p + d * l + [0, luck(-.4, .4), .1]], 1, 'bark', 6, scale=[.19, .13, .09]); ends(m, at(*(p + d * l + [0, 0, .1]), ry=90 - math.degrees(u)), .08)
    lit = []
    for y in (-5.6, .2, 5.9):  # somebody has hung lamps in there
        lit.append(np.array([.15, y, 2.75])); m.tube([(.15, y, 3.25), (.15, y, 2.86)], .008, 'zinc', 4, caps=(False, False)); m.turned(at(.15, y, 2.62), [(0, -.02), (.075, 0), (.085, .17), (.05, .22), (0, .25)], 'bits', 8, tint=(1, .60, .25), glow=.7, flag='bare')
    m.snow(deep=.34, step=.16, faces=1100, above=2.9, hang=.2, least=.05); m.icicles((-.9, L - .2, 3.2), (.9, L - .2, 3.2), every=.2, long=(.1, .8), thick=.014, skip=.3); m.shade(1.5, 64, dark=.10)
    for r in m.rows:  # and their light lies on the wood around them
        if r is not IN: continue
        near = sum(np.maximum(0, (r['N'] * (q - r['P'])).sum(1)) / np.maximum(.25, np.linalg.norm(q - r['P'], axis=1)) ** 3 for q in lit); r['glow'] = np.clip(.30 * near, 0, .30); r['ao'] = np.maximum(r['ao'], .30)
    return m


def stump():
    """What is left of that giant: 3 m across, torn off 2.6 m over the snow."""
    m = Model('stump'); n = 22; o = Vector((1, 4, 2)); z = [-.7, .0, .5, 1.3, 2.0]; r = [2.5, 1.95, 1.58, 1.46, 1.42]; G = []
    for zz, rr in zip(z, r): G.append([((rr * (1 + .10 * math.sin(a * 7 + 1) * (1.4 - min(1, zz)) * .8 + .12 * mnoise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, zz)) + o))) * math.cos(a), rr * (1 + .10 * math.sin(a * 7 + 1) * (1.4 - min(1, zz)) * .8 + .12 * mnoise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, zz)) + o)) * math.sin(a), zz) for a in np.linspace(0, 2 * math.pi, n + 1)])
    top = [(1.36 * math.cos(a), 1.36 * math.sin(a), 2.15 + .42 * mnoise.noise(Vector((math.cos(a) * 3.4, math.sin(a) * 3.4, 5)) + o) + .25 * ((i * 7) % 3 - 1)) for i, a in enumerate(np.linspace(0, 2 * math.pi, n + 1))]; top[-1] = top[0]; G.append(top)
    m.net(np.array(G)[:, ::-1][::-1][::-1], 'bark', both=True, uv=np.array([[(zz, a * 1.5) for a in np.linspace(0, 2 * math.pi, n + 1)] for zz in z + [2.3]]))
    I = [[(x * .86, y * .86, zz - .05) for x, y, zz in top], [(x * .55, y * .55, 1.85) for x, y, zz in top], [(0, 0, 1.75)] * (n + 1)]; m.net([top] + I, 'wood', both=True, tint=(.78, .58, .40))
    for i in range(7): a = i * .9 + .2; d = np.array([math.cos(a), math.sin(a), 0]); m.tube([d * 1.3 + [0, 0, .55], d * 2.1 + [0, 0, .18], d * 3.1 + [0, 0, -.25]], 1, 'bark', 7, scale=[.42, .28, .14], caps=(False, False))
    m.snow(deep=.40, step=.11, faces=700, above=1.3, hang=.25, least=.05); m.drift(1.7, 1.9, .6, way=(.2, 1), rings=5, n=18); return m.shade(1.6, 56)


def stack(name, long, high, deep, roof):
    """Split logs, one on the other. Their ends show on both long sides: x runs along it, y through it."""
    m = Model(name); z = .10; row = 0
    while z < high:
        x = -long / 2 + .10 + (row % 2) * .06
        while x < long / 2 - .06:
            r = luck(.085, .125); split = luck() < .55
            for s in (-1, 1): M = at(x, s * (deep / 2 + luck(-.03, .05)), z, rx=-90 * s, rz=0) @ at(rz=luck(0, 360)); ends(m, M @ np.diag([1, .72 if split else 1, 1, 1.]), r * 1.12)
            x += r * 2.05
        z += .195; row += 1
    for s in (-1, 1): m.add([(-long / 2, s * (deep / 2 - .06), 0), (long / 2, s * (deep / 2 - .06), 0), (long / 2, s * (deep / 2 - .06), high), (-long / 2, s * (deep / 2 - .06), high)], [(0, s, 0)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], [(0, 1, 2), (0, 2, 3)], 'bark', tint=(.12, .10, .09))
    for s in (-1, 1):
        for i in range(int(high / .2)): m.tube([(s * (long / 2 - .02), -deep / 2, .1 + i * .2), (s * (long / 2 - .02), deep / 2, .1 + i * .2)], .11, 'bark', 6, caps=(False, False))
        m.tube([(s * (long / 2 + .14), -deep / 2 + .1, -.4), (s * (long / 2 + .14), -deep / 2 + .1, high + .1)], .06, 'wood', 7, tint=OLD()); m.tube([(s * (long / 2 + .14), deep / 2 - .1, -.4), (s * (long / 2 + .14), deep / 2 - .1, high + .1)], .06, 'wood', 7, tint=OLD())
    if roof: m.box(at(0, 0, high + .10, rx=5), (long + .6, deep + .5, .05), 'tin', edge=0, tint=(.5, .42, .38)); m.snow(deep=.36, step=.09, faces=700, above=high, hang=.3, least=.05); m.icicles((-long / 2 - .2, deep / 2 + .22, high + .07), (long / 2 + .2, deep / 2 + .22, high + .07), every=.2, long=(.05, .35), thick=.01, skip=.5)
    return m.shade(1, 48)


def trestle():
    """Two round legs, spread, a beam on top at z = 1 and a cross between them. The game makes them as long as they have to be."""
    m = Model('bridgetrestle')
    for s in (-1, 1): m.tube([(s * 1.05, 0, -.25), (s * .62, 0, .93)], .085, 'bark', 7, caps=(False, True)); m.beam((s * .98, .07, .12), (-s * .68, .07, .78), .05, .11, 'wood', edge=0, tint=OLD())
    m.tube([(-.95, 0, .95), (.95, 0, .95)], .085, 'wood', 7, tint=OLD(.9)); return m.shade(.6, 40)


def treehouse():
    """A platform around a spruce, 2.4 m across, with a rail, a lamp, a small roof and a ladder that stands at y = 1.35. Its floor is z = 0, the trunk goes through 0, 0."""
    m = Model('treehouse')
    for i in range(12): x = -1.1 + i * .2; m.box(at(x, 0, -.03, rz=90), (2.4 + luck(-.08, .08), .185, .05), 'wood', edge=.006, cuts=2, tint=OLD(1.2))
    for s in (-1, 1): m.tube([(-1.2, s * .5, -.14), (1.2, s * .5, -.14)], .08, 'bark', 7); [m.beam((t * 1.05, s * .5, -.18), (t * .14, s * .12, -1.15), .07, .07, 'wood', tint=OLD()) for t in (-1, 1)]
    for x, y in ((-1.13, -1.13), (1.13, -1.13), (1.13, 1.13), (-1.13, 1.13), (-1.13, 0), (1.13, 0), (0, -1.13)): m.tube([(x, y, -.1), (x + luck(-.02, .02), y, 1.02)], .042, 'wood', 6, tint=OLD())
    for a, b in (((-1.13, -1.13), (1.13, -1.13)), ((1.13, -1.13), (1.13, 1.13)), ((-1.13, -1.13), (-1.13, 1.13))):
        for z in (.5, .98): m.tube([(*a, z), (*b, z + luck(-.03, .03))], .034, 'wood', 6, tint=OLD())
    for x, y in ((-1.0, -1.0), (1.0, -1.0), (1.0, .5), (-1.0, .5)): m.tube([(x, y, 0), (x, y, 2.3 + (.25 if y < 0 else 0))], .045, 'wood', 6, tint=OLD())
    for i in range(9): x = -1.28 + i * .32; m.box(at(x, -.25, 2.44, rz=90) @ at(ry=8), (2.1, .31, .035), 'wood', edge=.004, cuts=1, tint=OLD(.9))
    for s in (-1, 1): m.tube([(s * .24, 1.95, -3.4), (s * .22, 1.22, .55)], .038, 'wood', 6, tint=OLD(1.1))
    for i in range(12): k = i / 11.5; m.tube([(-.25, 1.95 - .70 * k, -3.25 + 3.6 * k), (.25, 1.95 - .70 * k, -3.25 + 3.6 * k)], .022, 'wood', 5, tint=OLD(1.2))
    m.turned(at(.75, .42, 1.95), [(.0, -.02), (.08, .0), (.09, .18), (.055, .24), (0, .27)], 'bits', 8, tint=(1, .62, .26), glow=.6); m.tube([(.75, .42, 2.2), (.75, .42, 2.35)], .008, 'zinc', 4)
    m.snow(deep=.26, step=.07, faces=700, above=-.1, hang=.3, least=.04); m.icicles((-1.2, .78, 2.28), (1.2, .78, 2.28), every=.16, long=(.05, .3), thick=.009, skip=.4); return m.shade(1, 56, ground=False, dark=.1)


def outhouse():
    """A wooden loo, 1.9 m long, 1.7 m wide, 2.3 m to the eaves, with a heart in its door. The top of the snow on its roof rises by 30 degrees."""
    m = Model('outhouse'); L, W, E, P = .95, .85, 2.3, math.tan(math.radians(30)); top = lambda x: E + P * (W - abs(x)) - .24
    for M, half in ((at(0, L, 0), W), (at(0, -L, 0, rz=180), W), (at(W, 0, 0, rz=-90), L), (at(-W, 0, 0, rz=90), L)):
        gable = half == W; n = int(2 * half / .15)
        for i in range(n):
            x = -half + (i + .5) * 2 * half / n
            if gable and M[1, 3] > 0 and abs(x) < .36: continue
            h = (top(x) if gable else top(W)) - .03; m.board(M @ at(x, -.01, h / 2 - .2, ry=90), h + .4, 2 * half / n - .006, .028, 2, tint=OLD(1.05), ends='')
    F = at(0, L + .02, 0)
    for i in range(5): m.board(F @ at(-.29 + i * .145, 0, .98, ry=90), 1.86, .14, .032, 2, tint=np.array([.46, .33, .24]) * luck(.85, 1.15))
    for z in (.35, 1.5): m.board(F @ at(0, .03, z), .68, .12, .022, 1, tint=(.38, .28, .2))
    t = np.linspace(0, 2 * math.pi, 15)[:-1]; hx, hz = .0066 * 16 * np.sin(t) ** 3, .0066 * (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)); q = [(0, .038, 1.24)] + [(a, .038, 1.24 + b) for a, b in zip(hx, hz)]; m.add(q, [(0, 1, 0)] * 15, [(a * .2, c * .2) for a, _, c in q], [(0, i + 1, (i + 1) % 14 + 1) for i in range(14)], 'bits', M=F, tint=(1, .55, .22), glow=.5)
    m.box(F @ at(.28, .05, .95, ry=90), (.16, .035, .03), 'slide', edge=.004, tint=(.02, .02, .02), wear=.6); m.box(at(0, L + .55, .06), (.75, .45, .03), 'weave', edge=.006, tint=(.45, .20, .10))
    for s in (-1, 1): m.box(at(s * .55, 0, top(.55) + .005) @ at(ry=s * 30), (1.32, 2 * L + .55, .045), 'wood', edge=.006, cuts=1, tint=OLD(.7))
    sn = m.snow(deep=.30, step=.06, faces=700, above=1.9, hang=.25, lump=.07, slope=55, least=.04); m.icicles((-W - .2, L + .2, top(W + .2) - .02), (-W - .2, -L - .2, top(W + .2) - .02), every=.15, long=(.04, .3), thick=.009, skip=.4)
    m.drift(.95, 1.0, .35, way=(0, -1), rings=5, n=16); return m.shade(.9, 56)


ALL = dict(marten=marten, martensmall=lambda: marten('martensmall', 620), hutfront=hutfront, hollow=hollow, stump=stump, longstack=lambda: stack('longstack', 7.0, 1.55, 1.3, True), woodpile=lambda: stack('woodpile', 6.6, .62, 3.5, False), bridgetrestle=trestle, treehouse=treehouse, outhouse=outhouse)
VIEW = dict(marten=((-3.6, 9.5, 3), (0, 0, 2.9)), martensmall=((-3.6, 9.5, 3), (0, 0, 2.9)), hutfront=((-3, 8, 1.8), (0, 0, 1.2)), hollow=((3.5, 17, 2.4), (0, 0, 1.6)), stump=((3, 8, 3), (0, 0, 1)), longstack=((3, 7, 2), (0, 0, .8)), woodpile=((3, 7, 2), (0, 0, .4)), treehouse=((3.5, 6, 1.5), (0, 0, .2)), outhouse=((2, 5, 1.7), (0, 0, 1.3)), bridgetrestle=((2, 4, 1), (0, 0, .5)))

if __name__ == '__main__':
    which = sys.argv[3].split(',') if len(sys.argv) > 3 else None; begin(47); done = {}
    for i, (n, f) in enumerate(ALL.items()):
        if which is None or n in which: seed(500 + i); done[n] = f()
    if which is None: write('things_wood', list(done.values()), sys.argv[1])
    for n, m in done.items(): print(n, m.count)
    if len(sys.argv) > 2 and sys.argv[2] != '-': k = next(iter(done)) if which is None else which[0]; preview([(m, None) for m in done.values()], sys.argv[2], cam=VIEW[k][0], to=VIEW[k][1], lens=50, size=(640, 520), samples=10, sun=(300, 14))
