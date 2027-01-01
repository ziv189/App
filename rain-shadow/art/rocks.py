# What lies and stands between the trunks: young spruces half under the snow, stumps, a fallen log, boulders with caps of
# snow, dead twigs, and the hollow the wind leaves around every trunk. The game sets them out by rules (src/view/real/treefloor.js).
#
#   python art/rocks.py models <folder for the game> <scratch>     floor.json, one part for each of them, in the order of ORDER
#   python art/rocks.py look <scratch>                             all of them in a row, in the real light
#
# Everything uses the sheet of the spruces (spruce_twigs.py): its needles, its bark, its snow and its rock.

import math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import spruce_grow as G
from spruce_grow import NEEDLES, SNOW, WOOD, Shape, cell_uv, mix, smooth, unit

ORDER = ['young', 'younger', 'stump', 'log', 'rock', 'slab', 'twigs', 'well', 'drift']
ROUND = lambda n: np.linspace(0, 2 * math.pi, n)[None, :]
no_axis = lambda z: np.zeros(np.shape(z) + (2,))


def waves(a, seed, *strong):
    """A wobble around a circle: one strength for two waves, one for three, and so on."""
    return sum(k * np.sin(a * (i + 2) + seed * (i + 1.7)) for i, k in enumerate(strong))


def still(p, there=1.):
    """Nothing here moves. The second number says how much of it there is: snow that runs out into the ground gets thinner and thinner."""
    o = np.zeros(p.shape[:-1] + (2,)); o[..., 1] = there; return o


def solid(p):
    """A place on the strip of bark, which is there everywhere: for snow without holes."""
    return np.broadcast_to([(G.SHEET - G.BARK / 2) / G.SHEET, .5], p.shape[:-1] + (2,))


def facing(p, closed=True):
    """Which way a net of points faces. Its first and last column are the same place, if it is closed."""
    a = np.gradient(p, axis=0)
    if closed: q = np.concatenate([p[:, -2:-1], p, p[:, 1:2]], 1); b = (q[:, 2:] - q[:, :-2]) / 2
    else: b = np.gradient(p, axis=1)
    n = unit(np.cross(a, b)); mid = p.mean((0, 1)) - [0, 0, .3]; out = np.sign((n * (p - mid)).sum(-1).mean()) or 1; n = n * out
    if np.ptp(p[0], axis=0).max() < 1e-4: n[0] = unit(n[1].mean(0))
    return n


# ---------------------------------------------------------------------------------------------------------------- stones

def boulder(seed, size, flat=1., cuts=11, rows=11, cols=17):
    """
    A block the ice broke off and the weather has rounded: a ball with flat sides cut into it, and bumps. Answers its net, from
    the top down, and how far along its skin every row is.
    """
    g = np.random.default_rng(seed); th = np.linspace(0, 2.15, rows)[:, None]; a = ROUND(cols); th, a = np.broadcast_arrays(th, a)
    d = np.stack([np.sin(th) * np.cos(a), np.sin(th) * np.sin(a), np.cos(th)], -1); k = g.normal(size=(9, 3)); f = g.uniform(0, 6.28, 9)
    p = d * (1 + sum(np.sin(d @ (k[i] * (1.2 + .7 * i)) + f[i]) * .12 / (1 + .6 * i) for i in range(9)))[..., None]
    for _ in range(cuts):
        n = unit(g.normal(size=3) * [1, 1, .8]); reach = g.uniform(.62, .88); over = np.maximum(p @ n - reach, 0); p = p - n * (over * .86)[..., None]
    p = p * np.asarray(size) * [1, 1, flat]; p[:, -1] = p[:, 0]; p[0] = p[0].mean(0); return p


def cap(s, p, seed, thick, reach=.62):
    """
    Snow on a boulder: it lies where the stone is flat enough, and it is plump. From its rim it rises steeply and is round on
    top, whatever edges the stone has below it. `p` is the net of the stone.
    """
    rows, cols = p.shape[:2]; a = ROUND(cols)[0]; up = facing(p)[..., 2]; row = np.arange(rows)
    end = np.array([next((i - 1 + (up[i - 1, c] - .46) / max(up[i - 1, c] - up[i, c], 1e-3) for i in row[1:] if up[i, c] < .46), rows - 1.) for c in range(cols)])
    at = lambda c, r: np.array([np.interp(r, row, p[:, c, i]) for i in range(3)]); rim = np.stack([at(c, min(end[c], rows * reach)) for c in range(cols)])
    for _ in range(3): q = np.concatenate([rim[-2:-1], rim, rim[1:2]]); rim = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4; rim[-1] = rim[0]
    rim = rim + np.array([0, 0, 1.]) * (waves(a, seed, .03, .025, .02) - .02)[:, None]; mid = rim[:-1].mean(0) * [1, 1, 0]; top = p[..., 2].max() + thick; P = []
    for k, h, out in ((0, 1, 0), (.28, None, 0), (.52, None, 0), (.72, None, 0), (.88, None, 0), (.97, None, .04), (1.0, .10, .065), (1.0, -.05, .060), (.95, -.14, -.02)):
        h = (1 - k ** 2.5) ** .60 if h is None else h; flat = (rim - mid) * [1, 1, 0]; side = unit(flat); z = rim[:, 2] + (top - rim[:, 2]) * h * (1 + .05 * np.sin(a * 3 + seed + k * 3) * (k > 0))
        P.append(mid + flat * k + side * out + np.array([0, 0, 1.]) * z[:, None])
    P = np.stack(P); P[:, -1] = P[:, 0]; P[0] = P[0].mean(0); s.sheet(P, facing(P), solid(P), still(P), SNOW); return end


def stone(seed, size, flat, thick, sink):
    s = Shape(); p = boulder(seed, size, flat); p = p - [0, 0, sink * p[..., 2].max()]; cols = p.shape[1]
    # The picture goes around it once: half of it forward and half of it back, so its ends meet.
    u = 1 - np.abs(np.linspace(-1, 1, cols)); v = np.linspace(.96, -.96, p.shape[0])[:, None]; uv = cell_uv((2, 1), np.broadcast_to(u * .96 + .02, p.shape[:2]) * G.LONG / G.REACH, np.broadcast_to(v, p.shape[:2]))
    n = facing(p); end = cap(s, p, seed, thick); under = np.clip(end[None, :] + .3 - np.arange(len(p))[:, None], 0, 1)[..., None]      # what nobody sees stays well below the snow
    s.sheet(p * (1 - under * [.12, .12, 0]) - under * [0, 0, .09], n, uv, still(p), WOOD); s.done(); return s


# ----------------------------------------------------------------------------------------------------------------- wood

def dome(s, at, r, high, seed, cols=13, lean=0.):
    """A round cushion on something round, a little wider than what it lies on."""
    a = ROUND(cols); w = 1 + waves(a, seed, .07, .05); P = []
    for k, h in ((0, 1), (.42, .93), (.74, .70), (.95, .36), (1.07, .06), (1.02, -.10), (.9, -.14)): P.append(np.stack([at[0] + np.cos(a[0]) * k * r * w[0] + lean * h, at[1] + np.sin(a[0]) * k * r * w[0], np.full(cols, at[2] + h * high)], -1))
    P = np.stack(P); s.sheet(P, facing(P), solid(P), still(P), SNOW)


def stump(seed=4):
    """Somebody has cut this one long ago. Its roots spread, and the snow on it has slid to one side."""
    s = Shape(); z = np.array([-.25, 0, .07, .15, .23, .27]); cols = 15; a = ROUND(cols); foot = np.exp(-np.maximum(z, 0) / .08)[:, None]; slant = lambda p: .05 * np.cos(a) * smooth(.1, .25, z[:, None])
    r = .185 * (1 + .95 * foot * (.40 + .60 * np.sin(a * 2.5 + 1) ** 2) + waves(a, seed, .04, .04)); p = np.stack([np.cos(a) * r, np.sin(a) * r, z[:, None] + slant(a)], -1); p[:, -1] = p[:, 0]
    uv = np.stack(np.broadcast_arrays((G.SHEET - G.BARK + 3 + np.linspace(0, 1, cols)[None] * (G.BARK - 6)) / G.SHEET, z[:, None] / 7.), -1); s.sheet(p, facing(p), uv, still(p), WOOD)
    dome(s, (-.045, .03, .255), .205, .15, seed, lean=-.04); s.done(); return s


def log(edge, seed=6):
    """A spruce that fell years ago. Snow lies along it, and a few dead branches stand up."""
    g = np.random.default_rng(seed); s = Shape(); line = lambda x: np.stack([x, .10 * np.sin(x * .9), .08 + .03 * np.sin(x * 1.7) - .05 * x / 2.3], -1); x = np.linspace(-2.2, 2.3, 10); thick = lambda x: np.interp(x, [-2.2, 2.3], [.175, .09])
    G.tube(s, line(x), thick(x), 9, still, repeat=1.); n = 19; x = np.linspace(-2.1, 2.2, n); c, r = line(x), thick(x); ends = np.sin(np.linspace(.10, math.pi - .10, n)) ** .45
    high = (.13 + .045 * np.sin(x * 2.3 + 1) + .035 * np.sin(x * 5.1) + .02 * np.sin(x * 9.7)) * ends; P = []
    for e, h, w in ((-1.0, -.10, .95), (-1.06, .10, 1.06), (-.80, .62, 1), (-.35, .94, 1), (.1, 1, 1), (.55, .84, 1), (.9, .46, 1), (1.06, .10, 1.06), (1.0, -.10, .95)):
        side = e * (r * 1.08 + .025) * (.6 + .4 * ends); lies = np.sqrt(np.maximum(r ** 2 - np.minimum(np.abs(side), r) ** 2, 0)) * .96; P.append(c + np.stack([np.zeros(n), side, lies + high * h], -1))
    P = np.stack(P, 1); s.sheet(P, facing(P, False), solid(P), still(P), SNOW)
    for i in range(7): b = G.Branch(g, np.array([g.uniform(-1.6, 2.1), 0, .14]), g.uniform(0, 6.28), g.uniform(.35, .8), .0, .2, 0); b.part = 0; G.spray_card(s, b, (3, 0), 2, .1, 1, edge, no_axis)
    s.done(); return s


def twigs(edge, seed=12):
    """Dead twigs of a bush that is under the snow."""
    g = np.random.default_rng(seed); s = Shape()
    for i in range(8):
        b = G.Branch(g, np.array([g.normal(0, .12), g.normal(0, .12), -.10]), g.uniform(0, 6.28), g.uniform(.3, .8), .0, .1, 0); b.part = 0; b.path[:, 2] += np.linspace(0, .30, len(b.path)) * g.uniform(.2, 1); G.spray_card(s, b, (3, 0), 2, .1, .8, edge, no_axis)
    s.done(); return s


def young(edge, seed, tall, wide, ring, each=5):
    """A little spruce that looks out of the snow. Most of it is below. At this age its branches still point up."""
    g = np.random.default_rng(seed); s = Shape(); h = tall - .22; n = 0; z = np.linspace(-.2, tall - .1, 4); G.tube(s, np.stack([z * 0, z * 0, z], -1), np.linspace(.024, .006, 4), 4, still)
    while h > -.14:
        t = (tall - h) / tall; reach = wide * min(1.05, t + .04) ** .85
        for i in range(each):
            a = n * 2.4 + i / each * 2 * math.pi + g.normal(0, .25); l = reach * g.uniform(.6, 1.2); b = G.Branch(g, np.array([0, 0, h + g.normal(0, .03)]), a, max(.15, l), .05 + .42 * t, .8, .5); b.part = max(.34, b.part); b.load = g.random(); cell = int(g.random() < .5); m = 1 if g.random() < .5 else -1
            rows = 2 if l > .35 else 1; G.spray_card(s, b, (0, cell), rows, .55, 1.25, edge, no_axis, mirror=m); G.curtain_card(s, b, (1, cell), 1, .3 * m, .8, edge, no_axis)
            if b.load < .50 and l > .17: G.snow_on(s, b, .5 + .45 * g.random(), .05 + .08 * l, .55, 1.25, edge, m, 1, rows, .05, .97)
        h -= ring * g.uniform(.8, 1.2) * (.75 + .5 * t); n += 1
    for q in range(2):                                # its shoot
        a = q * 1.57 + .4; side = np.array([math.cos(a), math.sin(a), 0]); w, l = .16, .46; base = np.array([0, 0, tall - .40]); P = np.array([[base + e * side * w * .5 + [0, 0, h_] for e in (-1, 1)] for h_ in (0, l)])
        UV = np.array([[[(G.CW + k * G.REACH / G.LONG * G.CW) / G.SHEET, 1 - (3 * G.CH + G.CH / 2 * v) / G.SHEET] for v in (.76, .24)] for k in (.58, 1)]); s.sheet(P, np.broadcast_to(np.array([-side[1], side[0], .4]), P.shape), UV, still(P), NEEDLES)
    s.done(); return s


# ---------------------------------------------------------------------------------- snow that runs out into the ground

def well(edge, seed=15):
    """The wind leaves a hollow around a trunk, and a soft rim around that. Needles and small twigs lie in it. One meter is one meter."""
    g = np.random.default_rng(seed); s = Shape(); R = np.array([.08, .30, .55, .85, 1.2, 1.6, 2.05, 2.5])[:, None]; H = np.array([.0, .015, .055, .10, .085, .045, .012, -.02])[:, None]; a = ROUND(22)
    w = 1 + waves(a, 1., .10, .07, .0, .04); p = np.stack([np.cos(a) * R * w, np.sin(a) * R * w, H * (1 + .35 * np.sin(a + .6) + .2 * np.sin(a * 3))], -1); s.sheet(p, facing(p), solid(p), still(p, np.array([1, 1, 1, .92, .72, .42, .14, 0])[:, None]), SNOW)
    for i in range(7):                                # what has fallen down
        u0, v0 = g.uniform(.02, .55), g.choice([.53, .76]); du, dv = .40, .23; t = g.uniform(0, 6.28); far = g.uniform(.4, 1.5); at = np.array([math.cos(i * 2.4), math.sin(i * 2.4)]) * far
        e = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * [.32, .117]; q = e @ np.array([[math.cos(t), math.sin(t)], [-math.sin(t), math.cos(t)]]) + at; z = np.interp(np.linalg.norm(q, axis=1), R[:, 0], H[:, 0]) * 1.2 + .03
        uv = np.stack([(G.CW + (u0 + np.array([0, 1, 1, 0]) * du) * G.CW) / G.SHEET, 1 - (3 + v0 + np.array([1, 1, 0, 0]) * dv) * G.CH / G.SHEET], -1); P = np.concatenate([q, z[:, None]], 1)
        s.add(P, np.broadcast_to([0, 0, 1.], P.shape), uv, still(P), NEEDLES, np.array([[0, 1, 2], [0, 2, 3]]))
    s.done(); return s


def drift(seed=3):
    """
    Snow that has blown against something small: a hollow where the wind comes from, and a long tail behind. The wind blows to
    +x here. About one meter to all sides of a thing half as wide. The game turns it into its own wind and makes it as large
    as the thing is.
    """
    s = Shape(); k = np.array([.12, .34, .50, .66, .84, 1.0])[:, None]; a = ROUND(22); lee = np.maximum(np.cos(a), 0) ** 1.4; luv = np.maximum(-np.cos(a), 0)
    r = (.95 + .85 * lee + waves(a, seed, .05, .05)) * k; h = np.array([.17, .15, .105, .055, .016, -.03])[:, None] * (.55 + .75 * lee) - np.array([0, .02, .06, .03, 0, 0])[:, None] * luv
    p = np.stack([np.cos(a) * r, np.sin(a) * r, h], -1); s.sheet(p, facing(p), solid(p), still(p, np.array([1, 1, .9, .62, .24, 0])[:, None]), SNOW); s.done(); return s


# ---------------------------------------------------------------------------------------------------------------- all of it

def all_of_them(scratch):
    from spruce import outline
    e = outline(scratch)
    return dict(young=young(e, 5, 1.35, .62, .145), younger=young(e, 9, .80, .46, .15, 4), stump=stump(), log=log(e), rock=stone(23, (.74, .58, .50), 1., .11, .24), slab=stone(34, (1.02, .74, .42), 1., .10, .26), twigs=twigs(e), well=well(e), drift=drift())


def light_of(name, s):
    """These lie any way round, so only the sky and the snow are worked out, and the sun comes from the ground (`reaches`)."""
    one = np.ones(len(s.p)); z = s.p[:, 2]; r = np.hypot(s.p[:, 0], s.p[:, 1])
    if name.startswith('young'): up, _, down = G.shade(s, 7., .07); return up, np.clip(up * 1.15, 0, 1), down
    if name == 'well': return mix(.42, 1, smooth(.15, 1.1, r)), mix(.5, 1, smooth(.2, .8, r)), one * .9
    if name == 'drift': return mix(.60, 1, smooth(.35, .75, r)), one, one * .9
    low = smooth(-.06, .25, z); return mix(.55, 1, low), one, mix(.95, .75, low)


def models(out, scratch):
    import bpy
    from export import save_model
    from spruce import to_mesh
    bpy.ops.wm.read_factory_settings(use_empty=True); objects, size = [], {}; things = all_of_them(scratch)
    for name in ORDER: s = things[name]; o = to_mesh(s, name, light_of(name, s)); m = bpy.data.materials.new(name); o.data.materials.append(m); objects.append(o); size[name] = len(s.f)
    print(size); save_model('floor', objects, out, extra=dict(order=ORDER, faces=size))


def look(scratch, turn=100., spp=32, w=1500, h=420):
    import bpy, mathutils
    from spruce import develop, evening, paint, to_mesh
    sc, sun, sky, ground = evening(w, h, spp, scratch); mat = paint(scratch); x = -4.0; a = math.radians(turn); things = all_of_them(scratch); ground.rotation_quaternion = (1, 0, 0, 0)
    for name in ORDER:
        if name in ('well', 'drift'): continue
        o = to_mesh(things[name], name); o.data.materials.append(mat); b = dict(log=1.9, slab=.9, twigs=.35, stump=.4, younger=.45).get(name, .6); x += b; o.location = mathutils.Vector((math.cos(a), -math.sin(a), 0)) * x; x += b
    cd = bpy.data.cameras.new('c'); c = bpy.data.objects.new('c', cd); sc.collection.objects.link(c); sc.camera = c; d = mathutils.Vector((math.sin(a), math.cos(a), 0)); c.location = d * 5.6 + mathutils.Vector((0, 0, 1.9)); c.rotation_euler = (mathutils.Vector((0, 0, .35)) - c.location).to_track_quat('-Z', 'Y').to_euler(); cd.angle = math.radians(74); develop(sc, scratch, 'floor.png', 'floor')


if __name__ == '__main__': {'models': models, 'look': look}[sys.argv[1]](*sys.argv[2:])
