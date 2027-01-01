# The needles. Sprays of spruce twigs are built needle by needle and photographed from straight above: their color, which
# way every spot faces, and where there is nothing. Branches of the trees are bent cards of these pictures (spruce_grow.py).
#
#   python art/spruce_twigs.py <folder for the game> <folder for trial pictures> <folder with the pictures of bark and rock>
#
# Photographs that are in the folder for trial pictures already are not taken again: throw them away to get new ones.
#
# One sheet, 2048 by 2048. Two columns of 896 (1.6 m long) and four rows of 512, and on the right a strip of bark 256 wide
# that goes on from its top at its bottom, so a trunk of any length can use it.
#   row 0  two sprays from above, stem on the left      row 2  the snow that lies on a spray, and bare rock
#   row 1  two rows of hanging twigs from the side      row 3  a dead branch, and a top shoot over loose twigs

import math, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, cv2, numpy as np
from export import save_picture

SHEET, CW, CH, BARK = 2048, 896, 512, 256
LONG = 1.6                      # meters along a cell
WIDE = LONG * CH / CW
OVER = 2                        # drawn this many times larger, then made smaller

# ------------------------------------------------------------------------------------------------ twigs and needles

def along(path, s):
    """Places and directions at the lengths s along a line of points."""
    d = np.diff(path, axis=0); l = np.linalg.norm(d, axis=1); c = np.concatenate([[0], np.cumsum(l)])
    i = np.clip(np.searchsorted(c, s, 'right') - 1, 0, len(l) - 1); k = ((s - c[i]) / np.maximum(l[i], 1e-9))[:, None]
    return path[i] + d[i] * k, d[i] / np.maximum(l[i], 1e-9)[:, None], c[-1]

def curve(start, go, length, turn=0., sag=0., lift=0., n=9, rng=None, wander=.0):
    """A twig: starts in the direction `go`, turns in the plane of the picture, sags, and its end comes up again."""
    p = [np.array(start, float)]; a = math.atan2(go[1], go[0]); step = length / (n - 1); z = go[2] if len(go) > 2 else 0.
    for i in range(1, n):
        k = i / (n - 1); b = a + turn * k + (rng.normal(0, wander) if wander else 0)
        slope = z - sag * k + lift * k ** 3
        v = np.array([math.cos(b), math.sin(b), slope]); p.append(p[-1] + v / np.linalg.norm(v) * step)
    return np.array(p)

class Twigs:
    def __init__(s, seed): s.rng = np.random.default_rng(seed); s.list = []   # path, radius at both ends, needles per meter at both ends, length of a needle
    def add(s, path, r0, r1, n0, n1, long=.0135): s.list.append((path, r0, r1, n0, n1, long)); return path

def spray(seed, long=1.5, half=.39, sides=.05, rough=1.):
    """A flat branch from above: an axis, side twigs left and right, and smaller ones on those."""
    t = Twigs(seed); g = t.rng
    axis = t.add(curve((0, 0, 0), (1, g.normal(0, .03), 0), long, g.normal(0, .05), .12, .1, 24, g, .02), .008, .0018, 900, 1400)
    s = .06 * long; side = 1 if g.random() < .5 else -1; total = long
    while s < .985 * total:
        u = s / total; side = -side
        out = half * min(1, .22 + 2.6 * u) * (1 - u) ** .72 * (.35 + .65 * min(1, u / .12)) + .035
        if g.random() > .06 * rough:
            p, d, _ = along(axis, np.array([s])); p, d = p[0], d[0]; a = math.radians(62 - 24 * u + g.normal(0, 5))
            l = out / math.sin(a) * g.uniform(.72, 1.1)
            c, q = math.cos(a), math.sin(a) * side; go = (d[0] * c - d[1] * q, d[1] * c + d[0] * q, g.normal(-.06, .07))
            tw = t.add(curve(p, go, l, -side * g.uniform(.1, .32), g.uniform(.1, .5), g.uniform(.1, .5), 10, g, .03), .0028, .0012, 1500, 1500)
            r = .1 * l + .012; second = side
            while r < .95 * l:
                second = -second; pp, dd, _ = along(tw, np.array([r])); pp, dd = pp[0], dd[0]; b = math.radians(g.uniform(38, 56)); m = min((l - r) * g.uniform(.3, .6), .13) + .014
                c, q = math.cos(b), math.sin(b) * second; go = (dd[0] * c - dd[1] * q, dd[1] * c + dd[0] * q, dd[2] + g.normal(-.05, .12))
                t.add(curve(pp, go, m, -second * g.uniform(0, .3), g.uniform(0, .4), .2, 6, g, .03), .0017, .001, 1250, 1400)
                r += g.uniform(.018, .032)
        s += sides * g.uniform(.30, .56) * (1.15 - .5 * u)
    return t

def curtain(seed, long=1.5, drop=.5):
    """What hangs from a branch, from the side: short twigs along it that go out a little and then straight down."""
    t = Twigs(seed); g = t.rng; top = WIDE / 2 - .09
    axis = t.add(curve((0, top, 0), (1, 0, 0), long, -.05, 0, 0, 20, g, .012), .008, .0018, 500, 1300)
    s = .05 * long
    while s < .985 * long:
        u = s / long; p, _, _ = along(axis, np.array([s])); p = p[0]
        l = (drop * min(1, .3 + 2.4 * u) * (1 - u) ** .6 + .05) * g.choice([g.uniform(.25, .55), g.uniform(.6, 1.08)], p=[.4, .6])
        lean = g.uniform(-.1, .75); tw = curve(p + [0, 0, g.normal(0, .03)], (math.sin(lean), -math.cos(lean), 0), l, -lean * .8 + g.normal(0, .12), g.normal(0, .2), 0, 12, g, .035)
        t.add(tw, .0024, .001, 1500, 1500); r = .07 * l; second = 1
        while r < .96 * l:
            second = -second; pp, dd, _ = along(tw, np.array([r])); pp, dd = pp[0], dd[0]; b = math.radians(g.uniform(30, 55)) * second; m = (l - r) * g.uniform(.25, .5) + .016
            go = (dd[0] * math.cos(b) - dd[1] * math.sin(b), dd[1] * math.cos(b) + dd[0] * math.sin(b), g.normal(0, .2))
            t.add(curve(pp, go, m, -b * .6, g.normal(0, .2), 0, 6, g, .03), .0016, .0009, 1250, 1400)
            r += g.uniform(.018, .034)
        # And some that stand up a little on the axis, or its top would be a ruler.
        if g.random() < .5:
            a = g.uniform(.25, .75); t.add(curve(p, (math.cos(a), math.sin(a), g.normal(0, .3)), g.uniform(.03, .1) * (1.2 - u), .2, 0, 0, 6, g, .04), .0016, .0009, 1250, 1400)
        s += g.uniform(.011, .024)
    return t

def shoot(seed, long=1.5, half=.16, cy=0.):
    """The very top of a tree: a straight shoot with short twigs that point up and forward."""
    t = Twigs(seed); g = t.rng
    axis = t.add(curve((0, cy, 0), (1, 0, 0), long, 0, 0, 0, 20, g, .006), .007, .0022, 1100, 1300, .012); s = .02 * long
    while s < .93 * long:
        u = s / long; p, d, _ = along(axis, np.array([s])); ring = g.uniform(0, 2 * math.pi); a = math.radians(g.uniform(38, 62) - 12 * u)
        l = (half * (1 - u) ** .8 + .02) / math.sin(a) * g.uniform(.6, 1.1); go = (math.cos(a), math.sin(a) * math.cos(ring), math.sin(a) * math.sin(ring))
        tw = curve(p[0], go, l, -math.copysign(.25, math.cos(ring)), .0, .3, 8, g, .03); t.add(tw, .0024, .001, 1200, 1400, .012); r = .3 * l; second = 1
        while r < .9 * l and l > .07:
            second = -second; pp, dd, _ = along(tw, np.array([r])); pp, dd = pp[0], dd[0]; b = math.radians(45) * second
            t.add(curve(pp, (dd[0] * math.cos(b) - dd[1] * math.sin(b), dd[1] * math.cos(b) + dd[0] * math.sin(b), dd[2]), (l - r) * .4 + .01, -b * .5, 0, 0, 5, g, .03), .0014, .0009, 1250, 1400, .012); r += .035
        s += g.uniform(.012, .03)
    return t

def dead(seed, long=1.5, half=.36):
    """A branch without needles, broken here and there, with beards of lichen."""
    t = Twigs(seed); g = t.rng
    axis = t.add(curve((0, 0, 0), (1, 0, 0), long * .97, g.normal(0, .12), .1, .1, 24, g, .035), .010, .002, 0, 0); s = .05 * long; side = 1; beards = []
    while s < .95 * long:
        u = s / long; side = -side if g.random() < .8 else side; p, d, _ = along(axis, np.array([s])); p, d = p[0], d[0]; a = math.radians(66 - 20 * u + g.normal(0, 9))
        l = (half * min(1, .3 + 2.2 * u) * (1 - u) ** .7 + .03) / math.sin(a) * g.uniform(.25, 1.1); c, q = math.cos(a), math.sin(a) * side
        tw = t.add(curve(p, (d[0] * c - d[1] * q, d[1] * c + d[0] * q, g.normal(0, .1)), l, -side * g.uniform(0, .4), .2, 0, 9, g, .07), .0036, .0011, 0, 0); r = .2 * l; second = side
        while r < .95 * l:
            second = -second; pp, dd, _ = along(tw, np.array([r])); pp, dd = pp[0], dd[0]; b = math.radians(g.uniform(35, 65)); c, q = math.cos(b), math.sin(b) * second; m = (l - r) * g.uniform(.15, .5) + .01
            t.add(curve(pp, (dd[0] * c - dd[1] * q, dd[1] * c + dd[0] * q, g.normal(0, .2)), m, g.normal(0, .3), 0, 0, 6, g, .08), .0016, .0008, 0, 0)
            if g.random() < .55: beards.append(pp)
            r += g.uniform(.03, .07)
        s += g.uniform(.025, .06)
    for p in beards:
        for _ in range(g.integers(3, 9)): t.add(curve(p + g.normal(0, .008, 3), (g.normal(.4, .5), g.normal(0, .8), g.normal(0, .5)), g.uniform(.015, .06), g.normal(0, 2.2), 0, 0, 7, g, .35), .0006, .0004, -1, -1)
    return t

def litter(seed, cy=0.):
    """Small broken twigs and single needles, as they lie on the snow under a tree."""
    t = Twigs(seed); g = t.rng
    for i in range(46):
        p = (g.uniform(.05, LONG - .05), cy + g.uniform(-.17, .17), 0); a = g.uniform(0, 6.28); l = g.choice([g.uniform(.02, .05), g.uniform(.05, .15)], p=[.6, .4])
        tw = t.add(curve(p, (math.cos(a), math.sin(a), 0), l, g.normal(0, .6), 0, 0, 7, g, .05), .0018, .001, *((1100, 1300) if g.random() < .6 else (60, 200)))
        for r in np.arange(.02, l, .03):
            pp, dd, _ = along(tw, np.array([r])); b = g.uniform(.5, .9) * g.choice([-1, 1]); dd = dd[0]
            t.add(curve(pp[0], (dd[0] * math.cos(b) - dd[1] * math.sin(b), dd[1] * math.cos(b) + dd[0] * math.sin(b), 0), (l - r) * .5, 0, 0, 0, 5, g, .04), .0012, .0008, 1000, 1300)
    return t

def body(t):
    """All of it as triangles: round twigs of five sides, and every needle a thin keel of four."""
    g = t.rng; V, F, C = [], [], []; n = 0
    def put(v, f, c):
        nonlocal n
        V.append(v.reshape(-1, 3)); F.append(f.reshape(-1, 3) + n); C.append(c.reshape(-1, 3)); n += len(V[-1])
    for path, r0, r1, n0, n1, long in t.list:
        d = np.gradient(path, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        up = np.array([0, 0, 1.]); s = np.cross(d, up); s /= np.linalg.norm(s, axis=1, keepdims=True) + 1e-9; u = np.cross(s, d)
        m = len(path); a = np.arange(5) / 5 * 2 * math.pi; r = np.linspace(r0, r1, m)[:, None, None]
        v = path[:, None] + (s[:, None] * np.cos(a)[None, :, None] + u[:, None] * np.sin(a)[None, :, None]) * r
        i = np.arange(m - 1)[:, None] * 5 + np.arange(5)[None]; j = np.arange(m - 1)[:, None] * 5 + (np.arange(5)[None] + 1) % 5
        f = np.stack([np.stack([i, j, j + 5], -1), np.stack([i, j + 5, i + 5], -1)], 2)
        if n0 < 0: col = np.array([.20, .235, .15]) * g.uniform(.75, 1.25)                     # lichen
        elif n0 == 0: col = np.array([.17, .152, .135]) * g.uniform(.7, 1.3)                   # dead wood, gray
        else: col = np.array([.085, .052, .03]) * g.uniform(.8, 1.2)
        put(v, f, np.broadcast_to(col, v.shape))
        if n0 <= 0: continue
        total = np.linalg.norm(np.diff(path, axis=0), axis=1).sum(); k = int(total * (n0 + n1) / 2 + g.random())
        if k < 1: continue
        at = np.sort(g.random(k) ** (1 if n0 > .8 * n1 else .75)) * total; p, d, _ = along(path, at)
        s = np.cross(d, up); s /= np.linalg.norm(s, axis=1, keepdims=True) + 1e-9; u = np.cross(s, d)
        # Needles stand all around a twig, but the ones below are combed out to the sides.
        ring = g.uniform(0, 2 * math.pi, k); cs, sn = np.cos(ring), np.sin(ring); sn = np.where(sn < 0, sn * .35, sn * .8)
        q = s * cs[:, None] + u * sn[:, None]; q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9
        lean = np.radians(g.uniform(34, 62, k)); end = at > total - .012; lean = np.where(end, lean * .5, lean)
        v = d * np.cos(lean)[:, None] + q * np.sin(lean)[:, None]; v[:, 2] += .12; v /= np.linalg.norm(v, axis=1, keepdims=True)
        l = long * g.uniform(.72, 1.15, k) * np.clip(.55 + (total - at) / .05, .55, 1); w = .00062 * g.uniform(.85, 1.25, k)
        x = np.cross(v, up); x /= np.linalg.norm(x, axis=1, keepdims=True) + 1e-9; y = np.cross(x, v)
        b = p + v * .001; mid = b + v * (l * .55)[:, None] + up * (l * .03)[:, None]; tip = b + v * l[:, None]
        W = w[:, None]; quad = np.stack([b - x * W * .7, b + x * W * .7, b + y * W * .9, mid - x * W, mid + x * W, mid + y * W * 1.1, tip], 1)
        o = np.arange(k)[:, None, None] * 7
        f = np.array([[0, 2, 5], [0, 5, 3], [2, 1, 4], [2, 4, 5], [3, 5, 6], [5, 4, 6]])[None] + o
        # Dark green, a little blue, younger and lighter toward the tip of a twig, and now and then a dry brown one.
        young = np.clip(1 - (total - at) / .06, 0, 1) * .5; base = np.array([.020, .037, .016]) * (1 - young[:, None]) + np.array([.040, .062, .020]) * young[:, None]
        base = base * g.uniform(.65, 1.35, (k, 1)) * np.array([1, 1, 1]) + g.uniform(0, .004, (k, 3)); brown = g.random(k) < .025; base[brown] = [.07, .035, .014]
        put(quad, f, np.repeat(base[:, None], 7, 1))
    return np.concatenate(V), np.concatenate(F), np.concatenate(C)

# ------------------------------------------------------------------------------------------------------- the camera

def mesh(name, v, f, c):
    m = bpy.data.meshes.new(name); m.vertices.add(len(v)); m.vertices.foreach_set('co', v.astype(np.float32).ravel()); m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.ravel().astype(np.int32))
    m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32)); m.polygons.foreach_set('loop_total', np.full(len(f), 3, np.int32)); m.update()
    a = m.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel())
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o

def fresh(w, h, spp):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = spp; c.use_denoising = False; c.pixel_filter_type = 'BOX'; c.filter_width = 1
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.view_settings.view_transform = 'Raw'; sc.display_settings.display_device = 'sRGB'
    i = sc.render.image_settings; i.file_format = 'PNG'; i.color_mode = 'RGBA'; i.color_depth = '16'; i.compression = 5; sc.render.use_persistent_data = True
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); return sc

def paint(kind):
    """'color' shows the paint itself, 'way' which way it faces, 'light' what the whole sky puts on it."""
    m = bpy.data.materials.new(kind); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial')
    if kind == 'light': s = t.nodes.new('ShaderNodeBsdfDiffuse'); s.inputs[0].default_value = (.35, .35, .35, 1); t.links.new(s.outputs[0], out.inputs[0]); return m
    e = t.nodes.new('ShaderNodeEmission'); t.links.new(e.outputs[0], out.inputs[0])
    if kind == 'color': a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'Col'; t.links.new(a.outputs[0], e.inputs[0]); return m
    g = t.nodes.new('ShaderNodeNewGeometry'); k = t.nodes.new('ShaderNodeVectorMath'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = k.inputs[2].default_value = (.5, .5, .5)
    flip = t.nodes.new('ShaderNodeVectorMath'); flip.operation = 'SCALE'; back = t.nodes.new('ShaderNodeMath'); back.operation = 'MULTIPLY_ADD'; back.inputs[1].default_value = -2; back.inputs[2].default_value = 1
    t.links.new(g.outputs['Backfacing'], back.inputs[0]); t.links.new(g.outputs['Normal'], flip.inputs[0]); t.links.new(back.outputs[0], flip.inputs['Scale']); t.links.new(flip.outputs[0], k.inputs[0]); t.links.new(k.outputs[0], e.inputs[0]); return m

def photograph(name, twigs, scratch, high=CH, spp=12):
    """Color with soft shade in it, the way it faces, and how much of each spot is covered. Rows from above to below."""
    t0 = time.time(); v, f, c = body(twigs); w, h = CW * OVER, high * OVER; sc = fresh(w, h, spp); o = mesh(name, v, f, c)
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam; cd.type = 'ORTHO'; cd.ortho_scale = LONG; cam.location = (LONG / 2, 0, 2); got = {}
    for kind in ('color', 'way', 'light'):
        o.data.materials.clear(); o.data.materials.append(paint(kind)); sc.cycles.max_bounces = 2 if kind == 'light' else 0; sc.cycles.samples = spp * 2 if kind == 'light' else spp
        file = os.path.join(scratch, f'{name}_{kind}.png'); sc.render.filepath = file; os.path.exists(file) or bpy.ops.render.render(write_still=True); a = cv2.imread(file, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535; got[kind] = a[..., [2, 1, 0, 3]]
    small = lambda a: cv2.resize(a, (CW, high), interpolation=cv2.INTER_AREA)
    A = got['color'][..., 3:]; cover = small(A)[..., None] if A.ndim == 3 else A
    mean = lambda a: small(a[..., :3] * A) / np.maximum(cover, 1e-4)
    color, way, light = mean(got['color']), mean(got['way']) * 2 - 1, mean(got['light'])[..., :1] / .35
    print(f'{name}: {len(f)} triangles, {time.time() - t0:.0f} s, covers {cover.mean():.2f}')
    return color, way, np.clip(light, 0, 1.2), cover[..., 0]

def spread(a, cover, rounds=7):
    """Color also where there is nothing, or the edges would mix with black when the picture gets small."""
    out = a * cover[..., None]; w = cover.copy(); total, sum_ = out.copy(), w.copy(); levels = []
    for _ in range(rounds): levels.append((total, sum_)); total = cv2.resize(total, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); sum_ = cv2.resize(sum_, (total.shape[1], total.shape[0]), interpolation=cv2.INTER_AREA)
    fill = total / np.maximum(sum_, 1e-5)[..., None]
    for t, s in reversed(levels):
        up = cv2.resize(fill, (t.shape[1], t.shape[0]), interpolation=cv2.INTER_LINEAR); k = np.clip(s * 4, 0, 1)[..., None]; fill = np.where(s[..., None] > 1e-4, t / np.maximum(s, 1e-5)[..., None], up) * k + up * (1 - k)
    return fill

def lumps(g, shape, size, along, across):
    """Soft bumps of about `size` meters, 0 on the whole and 1 strong. `along` and `across` are dots for a meter."""
    n = cv2.GaussianBlur(g.normal(size=shape).astype(np.float32), (0, 0), sigmaX=size * along, sigmaY=size * across, borderType=cv2.BORDER_REFLECT)
    return (n - n.mean()) / n.std()

def snow(seed, *covers):
    """
    Old snow as it lies on a spray: on the needles of both sprays, so it fits either of them. It bridges the gaps between twigs,
    hangs over their ends in round lobes and has sunk in here and there. The last number is how thick it is, 0 to 1: a branch
    with little snow shows only the thick parts.
    """
    g = np.random.default_rng(seed); px = CW / LONG; size = (CH, CW); blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s * px, borderType=cv2.BORDER_REFLECT)
    bump = lambda s: lumps(g, size, s, px, px); held = np.minimum(*[blur(c, .017) for c in covers]); held = held / np.percentile(held[held > .1], 80)
    lies = (held + .09 * bump(.030) + .04 * bump(.012) > .62).astype(np.uint8)
    # Holes have snowed shut long ago. And snow has no points: it ends in round lobes with narrow notches between them.
    _, name, about, _ = cv2.connectedComponentsWithStats(1 - lies, connectivity=4); lies = (lies | (about[:, cv2.CC_STAT_AREA] < (.12 * px) ** 2)[name]).astype(np.uint8)
    disc = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(r * px) + 1,) * 2); lies = cv2.morphologyEx(lies, cv2.MORPH_OPEN, disc(.026)); deep = cv2.distanceTransform(lies, cv2.DIST_L2, 5) / px
    edge = np.sqrt(1 - (1 - np.clip(deep / .042, 0, 1)) ** 2); wide = np.clip(deep / .13, 0, 1)
    thick = edge * np.clip(.52 + .20 * wide + .17 * bump(.036) + .12 * bump(.085), .16, 1) + .04 * wide * bump(.018); thick = np.clip(blur(thick, .0062), 0, 1)
    thick = blur(np.maximum(thick, 0), .002) * (held > .2)
    high = .088 * thick + .0011 * bump(.011) + .0004 * bump(.004); pits = np.clip(bump(.006) - 2.1, 0, 1); high = high - .005 * pits
    gx, gy = (cv2.Sobel(high.astype(np.float32), cv2.CV_32F, *o, scale=1 / 8) * px for o in ((1, 0), (0, 1)))
    n = np.dstack([-gx, gy, np.ones(size)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    hollow = np.clip((blur(thick, .03) - thick) * 2.2, 0, .45); white = np.array([.846, .862, .880]) * (1 - .05 * pits)[..., None] * (1 - hollow[..., None] * np.array([1.1, 1., .85]))
    # Needles and crumbs of bark lie on it.
    dirt = np.zeros(size, np.uint8)
    for _ in range(170):
        x, y, a, l = g.uniform(0, CW), g.uniform(CH * .15, CH * .85), g.uniform(0, 2 * math.pi), g.uniform(.006, .016) * px
        cv2.line(dirt, (int(x * 16), int(y * 16)), (int((x + math.cos(a) * l) * 16), int((y + math.sin(a) * l) * 16)), int(g.uniform(110, 255)), 1, cv2.LINE_AA, 4)
    dirt = (dirt / 255. * .7)[..., None]; return white * (1 - dirt) + np.array([.07, .05, .03]) * dirt, n, thick

def smooth(a, b, x): k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)

def srgb(x): x = np.clip(x, 0, 1); return np.where(x < .0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - .055)

def main(out, scratch, bark):
    os.makedirs(scratch, exist_ok=True); px = CW / LONG
    color = np.zeros((SHEET, SHEET, 3), np.float32); shape = np.zeros((SHEET, SHEET, 3), np.float32); shape[...] = (.5, .5, .5); cover = np.zeros((SHEET, SHEET), np.float32)
    dice = np.random.default_rng(77)
    def put(row, col, got, y0=0, deep=.75, clumps=0.):
        """`clumps`: whole bunches of twigs are lighter and darker and lean their own way. From 20 m on that is all you see of them."""
        c, way, light, a = got; h = a.shape[0]; y = row * CH + y0; x = col * CW; shade = 1 - deep + deep * np.clip(light / np.percentile(light[a > .5], 92), 0, 1.15)
        if clumps:
            bump = lambda s: lumps(dice, a.shape, s, px, px); shade = shade * np.clip(1 + clumps * (.34 * bump(.050) + .22 * bump(.022)), .35, 1.9)[..., None]
            way = way + clumps * np.dstack([.34 * bump(.045), .34 * bump(.045), np.zeros(a.shape)])
        thin = 1 - np.clip(cv2.GaussianBlur(a, (0, 0), .03 * px) * 1.15, 0, 1)
        color[y:y + h, x:x + CW] = spread(c * shade, a); cover[y:y + h, x:x + CW] = a
        shape[y:y + h, x:x + CW] = np.clip(np.dstack([spread(way, a)[..., :2] * .5 + .5, thin]), 0, 1)
    for col, seed in ((0, 11), (1, 29)):
        put(0, col, photograph(f'spray{col}', spray(seed, half=.40 if col == 0 else .36, rough=1 + 2 * col), scratch), clumps=1.)
        put(1, col, photograph(f'curtain{col}', curtain(seed + 3, drop=.52 if col == 0 else .40), scratch), clumps=1.)
    c, n, thick = snow(5, cover[:CH, :CW], cover[:CH, CW:2 * CW]); y = 2 * CH; color[y:y + CH, :CW] = c; cover[y:y + CH, :CW] = thick; shape[y:y + CH, :CW] = np.dstack([n[..., :2] * .5 + .5, .6 * (1 - thick) ** 2])
    put(3, 0, photograph('dead', dead(5), scratch), deep=.5)
    put(3, 1, photograph('shoot', shoot(8), scratch, CH // 2)); put(3, 1, photograph('litter', litter(9), scratch, CH // 2), CH // 2, .5)
    read = lambda kind, n, mode=1: cv2.imread(os.path.join(bark, f'{kind}_{n}_1k.jpg'), mode).astype(np.float32) / 255
    def real(kind, deep): return (((read(kind, 'diff')[..., ::-1] + .055) / 1.055) ** 2.4) * read(kind, 'ao', 0)[..., None] ** deep
    # Rock with lichen, 1.75 m of it. Mirrored it goes once around a boulder (rocks.py).
    rock = real('lichen_rock', 1.3)[:585]; fit = lambda a: cv2.resize(a, (CW, CH), interpolation=cv2.INTER_AREA); cell = (slice(2 * CH, 3 * CH), slice(CW, 2 * CW))
    color[cell] = fit(rock) * np.array([1.05, 1, 1]); cover[cell] = 1; shape[cell] = np.dstack([fit(read('lichen_rock', 'nor_gl')[..., ::-1][:585])[..., :2], np.zeros((CH, CW))])
    # Bark. 256 dots go once around the trunk, and eight times as many up it.
    nor, lin = read('knotted_pine_bark', 'nor_gl')[..., ::-1], real('knotted_pine_bark', 1.5)
    def strip(a):
        """The picture of the bark eight times above itself, each time turned around the trunk a little further, with soft seams."""
        tile = cv2.resize(a, (BARK, BARK), interpolation=cv2.INTER_AREA); turns = [0, 93, 41, 170, 120, 211, 66, 147]; seam = 40; out = np.zeros((SHEET,) + tile.shape[1:], np.float32)
        for i, k in enumerate(turns):
            one, before = np.roll(tile, k, 1), np.roll(tile, turns[i - 1], 1); f = np.clip(np.arange(BARK) / seam, 0, 1).reshape((-1,) + (1,) * (tile.ndim - 1)); out[i * BARK:(i + 1) * BARK] = one * f + before * (1 - f)
        return out
    lin = lin / lin.mean((0, 1)) * np.array([.125, .108, .096]); lin = strip(lin); color[:, -BARK:] = lin; cover[:, -BARK:] = 1; shape[:, -BARK:] = np.dstack([strip(nor)[..., :2], np.zeros((SHEET, BARK))])
    np.savez_compressed(os.path.join(scratch, 'sheet.npz'), color=color, shape=shape, cover=cover)
    save_picture('spruce_sheet', np.dstack([srgb(color), cover]), out, quality=86); save_picture('spruce_shape', shape, out, quality=84)
    cv2.imwrite(os.path.join(scratch, 'sheet_rgba.png'), (np.clip(np.dstack([srgb(color)[..., ::-1], cover]), 0, 1) * 255 + .5).astype(np.uint8))   # for Cycles
    z = np.sqrt(np.clip(1 - ((shape[..., :2] * 2 - 1) ** 2).sum(-1), 0, 1)) * .5 + .5; cv2.imwrite(os.path.join(scratch, 'shape.png'), (np.dstack([z, shape[..., 1], shape[..., 0]]) * 255 + .5).astype(np.uint8))
    look = srgb(color) * cover[..., None] + np.array([.35, .45, .6]) * (1 - cover[..., None]); cv2.imwrite(os.path.join(scratch, 'sheet.png'), (np.clip(look, 0, 1) * 255).astype(np.uint8)[..., ::-1])

if __name__ == '__main__': main(*sys.argv[1:4])
