# The last sheet of the stack: small things that do not repeat. The room behind the window of the hut, the cut ends of logs,
# ice, rope, a thermometer, the glass of a lamp, what a loudspeaker and a radiator look like from outside. The room is a
# picture that Blender takes of a real little room. The others are drawn. things_textures.py puts them on their sheet.

import math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, cv2

N = 1024
# x, y, wide, high in pixels, counted from above. things_kit.bit() reads this too. Ropes run all the way across.
SPOTS = dict(room=(0, 0, 320, 320), end1=(320, 0, 160, 160), end2=(480, 0, 160, 160), end3=(320, 160, 160, 160), end4=(480, 160, 160, 160), lamp=(640, 0, 160, 160), speaker=(800, 0, 160, 160),
             grille=(640, 160, 160, 160), panel=(800, 160, 160, 160), ice=(0, 320, 256, 256), glass=(256, 320, 128, 128), plain=(384, 320, 128, 128), thermo=(960, 0, 64, 256), stripes=(512, 320, 256, 64), black=(512, 384, 128, 64),
             rope=(0, 640, 1024, 96), cable=(0, 736, 1024, 64), net=(0, 800, 1024, 224))


def room(size=320, samples=40):
    """What you see through the window: a lamp, a shelf, a pot on the stove, and curtains that are half drawn."""
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    def paint(name, c, rough=.7, glow=0):
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough
        if glow: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = glow
        return m
    wood, dark, white, red, iron, lamp = paint('w', (.34, .17, .07)), paint('d', (.10, .05, .025)), paint('c', (.75, .62, .45)), paint('r', (.45, .06, .03)), paint('i', (.03, .03, .03), .4), paint('l', (1, .62, .28), .5, 14)
    def box(p, s, m, r=0): bpy.ops.mesh.primitive_cube_add(size=1, location=p, rotation=(0, 0, r)); o = bpy.context.object; o.scale = s; o.data.materials.append(m); b = o.modifiers.new('b', 'BEVEL'); b.width = .006; return o
    def can(p, r, h, m): bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=p, vertices=24); o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
    for i in range(12): box((0, 1.9, .1 + i * .2), (3.4, .04, .19), wood if i % 3 else dark)
    for s in (-1, 1):
        for i in range(12): box((s * 1.6, .95, .1 + i * .2), (.04, 1.95, .19), wood)
    box((0, .95, -.02), (3.4, 2, .04), dark); box((0, .95, 2.3), (3.4, 2, .04), dark)
    for i in range(5): box((-1.2 + i * .6, .95, 2.2), (.10, 2, .14), dark)
    for z in (1.15, 1.55): box((-.55, 1.78, z), (1.3, .22, .03), wood)
    for i, (x, r, h, m) in enumerate(((-1.05, .05, .14, red), (-.9, .045, .11, white), (-.74, .05, .12, white), (-.5, .06, .2, iron), (-.3, .04, .16, red), (-.12, .05, .1, white))): can((x, 1.76, 1.17 + h / 2), r, h, m)
    for i in range(9): box((-1.1 + i * .075, 1.76, 1.57 + .11), (.05, .15, .2 + .02 * (i * 7 % 4)), (red, dark, white, wood)[i % 4])
    can((.95, 1.5, .45), .28, .9, iron); can((.95, 1.5, 1.7), .07, 1.5, iron); can((.92, 1.42, .98), .12, .14, red)
    box((-.1, .75, .74), (1.5, .7, .05), wood); can((-.35, .7, .82), .04, .10, white); can((.15, .8, .84), .035, .14, iron)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.085, location=(.18, .8, 1.52)); o = bpy.context.object; o.data.materials.append(lamp); bpy.ops.mesh.primitive_cone_add(radius1=.24, radius2=.05, depth=.18, location=(.18, .8, 1.66)); bpy.context.object.data.materials.append(iron); can((.18, .8, 2.0), .008, .6, iron)
    for s in (-1, 1):  # curtains with folds
        x = np.linspace(.30 if s > 0 else -.52, .56 if s > 0 else -.30, 60); pts = [(xx, .09 + .02 * math.sin(xx * 95) + .006 * math.sin(xx * 40), z) for z in (.55, 1.0, 1.85) for xx in x]; f = [(r * 60 + i, r * 60 + i + 1, r * 60 + i + 61, r * 60 + i + 60) for r in range(2) for i in range(59)]; me = bpy.data.meshes.new('c'); me.from_pydata(pts, [], f); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.materials.append(paint('cloth', (.55, .20, .09))); o = bpy.data.objects.new('c', me); sc.collection.objects.link(o)
    for e, p, c in ((26, (.18, .8, 1.40), (1, .58, .26)), (5, (.9, 1.2, .5), (1, .32, .08))): l = bpy.data.lights.new('l', 'POINT'); l.energy = e; l.color = c; l.shadow_soft_size = .08; o = bpy.data.objects.new('l', l); o.location = p; sc.collection.objects.link(o)
    cd = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cd); o.location = (0, -2.6, 1.28); o.rotation_euler = (Vector((0, 1, 1.24)) - o.location).to_track_quat('-Z', 'Y').to_euler(); cd.angle = math.radians(21.5); sc.collection.objects.link(o); sc.camera = o
    w = bpy.data.worlds.new('w'); sc.world = w
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = samples; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.resolution_x = sc.render.resolution_y = size; sc.render.image_settings.file_format = 'HDR'; path = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'things_room.hdr'); sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED)[..., ::-1]; a = a * (.42 / np.percentile(a.mean(-1), 80)); return np.clip(a / (1 + a * .35), 0, 1) ** (1 / 2.2)


def make():
    from things_textures import noise, scratches, slopes, step, mix
    c = np.full((N, N, 3), .80, np.float32); rough = np.full((N, N), .5, np.float32); high = np.zeros((N, N), np.float32); hold = np.ones((N, N), np.float32)
    def spot(name): x, y, w, h = SPOTS[name]; return (slice(y, y + h), slice(x, x + w)), w, h, *np.meshgrid((np.arange(w) + .5) / w * 2 - 1, (np.arange(h) + .5) / h * 2 - 1)
    s, w, h, x, y = spot('room'); c[s] = room(w); rough[s] = .12

    for k in range(4):  # the cut end of a log: rings, a crack or two, bark around it
        s, w, h, x, y = spot(f'end{k + 1}'); n1, n2 = noise(70 + k, 1.9, 1, 12)[:h, :w], noise(80 + k, 1.0, 20)[:h, :w]; r = np.hypot(x + (n1 - .5) * .22, y + .1 * (k % 2)) + (n1 - .5) * .10; a = np.arctan2(y, x)
        ring = .5 + .5 * np.sin(r * (52 + 9 * k) + n2 * 1.4); crack = np.zeros_like(r)
        for q in range(3 + k % 2): w0 = q * 2.2 + k * 1.3; crack = np.maximum(crack, step(.055 * (1 - r), .0, np.abs(np.angle(np.exp(1j * (a - w0 - .12 * np.sin(r * 7 + q)))))) * step(1, .2, r) * (.9 if q == 0 else .5))
        base = mix(np.array([.56, .43, .30]), np.array([.37, .26, .17]), (ring * .6 + .4 * n2)[..., None]); base = mix(base, np.array([.33, .30, .27]), (.35 + .3 * n1)[..., None]); bark = step(.90, .955, np.hypot(x, y) + (n2 - .5) * .05)
        c[s] = mix(base * (1 - .75 * crack[..., None]), np.array([.13, .10, .08]), bark[..., None]); rough[s] = .88; high[s] = -ring * .5 - crack * 4 + n2 * .6 + bark * 1.5

    s, w, h, x, y = spot('lamp'); r = np.maximum(np.abs(x), np.abs(y)); q = np.hypot(x, y); rib = .5 + .5 * np.sin(x * 46); hot = np.exp(-(q / .30) ** 2) + .55 * np.exp(-((y) / .10) ** 2 - (x / .55) ** 2); c[s] = (np.array([.22, .20, .19]) + .55 * rib[..., None] * .25 + hot[..., None] * np.array([1.0, .74, .42])) * step(1.0, .93, r)[..., None] + .03; rough[s] = .16; high[s] = rib * 1.6
    s, w, h, x, y = spot('speaker'); g = ((np.sin(x * 50) * np.sin(y * 50)) > .12); q = np.hypot(x, y); c[s] = np.where(g, .035, .30)[..., None] * (1 - .25 * step(.55, .2, q))[..., None] * np.ones(3); rough[s] = .55; high[s] = np.where(g, -1.5, 0) - q * 3
    s, w, h, x, y = spot('grille'); l = (y * 6.5) % 1; c[s] = (.30 - .26 * step(.55, .9, l) * step(.96, .90, np.abs(x)))[..., None] * np.ones(3); rough[s] = .5; high[s] = np.where(np.abs(x) < .93, l * 9, 4)
    s, w, h, x, y = spot('panel'); c[s] = np.array([.52, .53, .52]); rough[s] = .42
    def dot(u, v, r, col, up=3): q = np.hypot(x - u, y - v); m = step(r + .03, r, q); c[s] = mix(c[s], np.array(col), m[..., None]); high[s] += m * up
    dot(-.5, -.45, .30, (.86, .85, .80), 2); dot(.35, -.45, .30, (.86, .85, .80), 2)
    for u in (-.5, .35):
        for t in range(9): w0 = -2.4 + t * .6; cv2.line(im := np.ascontiguousarray(c[s]), (int((u + .20 * math.sin(w0) + 1) * w / 2), int((-.45 - .20 * math.cos(w0) + 1) * h / 2)), (int((u + .25 * math.sin(w0) + 1) * w / 2), int((-.45 - .25 * math.cos(w0) + 1) * h / 2)), (.06, .06, .06), 1, cv2.LINE_AA); c[s] = im
        im = np.ascontiguousarray(c[s]); cv2.line(im, (int((u + 1) * w / 2), int(.55 * h / 2)), (int((u + .14 + 1) * w / 2), int((.55 - .17) * h / 2)), (.5, .05, .03), 2, cv2.LINE_AA); c[s] = im
    dot(-.55, .35, .17, (.03, .20, .07), 6); dot(-.05, .35, .17, (.55, .55, .55), 6); dot(.5, .35, .26, (.55, .035, .02), 10)
    s, w, h, x, y = spot('ice'); n1, n2 = noise(90, 1.7, 2, 40)[:h, :w], noise(91, 1.2, 10)[:h, :w]; c[s] = mix(np.array([.55, .66, .74]), np.array([.86, .91, .95]), (n1 * .7 + n2 * .3)[..., None]); rough[s] = .07 + .10 * n2; high[s] = n1 * 5
    s, *_ = spot('glass'); c[s] = (.05, .06, .075); rough[s] = .05
    s, *_ = spot('plain'); c[s] = .8; rough[s] = .5
    s, *_ = spot('black'); c[s] = .01; rough[s] = .9
    s, w, h, x, y = spot('stripes'); g = ((x * 4 + y * 1) % 1) > .5; c[s] = np.where(g[..., None], np.array([.72, .50, .09]), np.array([.05, .05, .05])); rough[s] = .55
    s, w, h, x, y = spot('thermo'); im = np.full((h, w, 3), (.84, .82, .75), np.float32); cv2.rectangle(im, (3, 3), (w - 4, h - 4), (.25, .22, .2), 1)
    for t in range(21): yy = 24 + t * 9; long = 12 if t % 5 == 0 else 6; cv2.line(im, (w // 2 - 6 - long, yy), (w // 2 - 6, yy), (.1, .1, .1), 1); cv2.line(im, (w // 2 + 6, yy), (w // 2 + 6 + long, yy), (.1, .1, .1), 1)
    cv2.line(im, (w // 2, 18), (w // 2, h - 30), (.93, .93, .9), 5, cv2.LINE_AA); cv2.line(im, (w // 2, 150), (w // 2, h - 30), (.72, .05, .03), 3, cv2.LINE_AA); cv2.circle(im, (w // 2, h - 24), 7, (.72, .05, .03), -1, cv2.LINE_AA); c[s] = im; rough[s] = .3

    for name, strands, slant, col in (('rope', 15, 1.0, (.62, .55, .44)), ('cable', 34, 1.0, (.36, .36, .37))):  # three thick strands, twisted
        s, w, h, *_ = spot(name); X, Y = np.meshgrid(np.arange(w) / w, (np.arange(h) + .5) / h); a = (X * strands + Y * slant) % 1; lay = np.sqrt(np.maximum(0, 1 - (2 * a - 1) ** 2)); fib = .5 + .5 * np.sin((X * strands * 9 - Y * 14) * 2 * np.pi + 3 * np.sin(a * 6.28)); k = .30 + .70 * lay * (.82 + .18 * fib); c[s] = np.array(col)[None, None] * k[..., None]; high[s] = lay * (7 if name == 'rope' else 5) + fib * .7; rough[s] = .9 if name == 'rope' else .45
    # a net of orange plastic: long holes, side by side. Alpha says where there is plastic.
    s, w, h, *_ = spot('net'); X, Y = np.meshgrid(np.arange(w) / w * 16, (np.arange(h) + .5) / h * 4); row = np.floor(Y); u = (X + .5 * (row % 2)) % 1 - .5; v = Y % 1 - .5; d = ((np.abs(u) / .385) ** 2.6 + (np.abs(v) / .36) ** 2.6); mesh = step(.86, 1.14, d); band = (np.abs(Y - 0) < .10) | (np.abs(Y - 4) < .10); mesh = np.maximum(mesh, band); c[s] = (.10 + .70 * mesh)[..., None]; hold[s] = mesh; rough[s] = .55; high[s] = -np.clip(d, 0, 3) * .8
    return np.concatenate([np.clip(c, 0, 1), (hold * .5 + .5)[..., None]], -1), np.concatenate([np.clip(slopes(high, .5) * .5 + .5, 0, 1), np.clip(rough, .02, 1)[..., None]], -1)


if __name__ == '__main__':
    from PIL import Image
    a, b = make(); Image.fromarray((np.concatenate([a[..., :3], np.repeat(a[..., 3:] * 2 - 1, 3, 2), b], 1) * 255).clip(0, 255).astype(np.uint8)).save(sys.argv[1])
