# The light of the place, worked out once because the sun stands still: where it reaches the ground past every tree, with
# the soft edges a real sun gives a shadow, and how much of the sky each spot can see.
#
#   python art/light.py <folder of place.json> <scratch folder> <folder for the game> [step ...]
#
# Steps: sun, far and sky for each of two maps (near: where you ski, 12 cm a pixel; wide: all around it, 40 cm), then join.
# They end up in one picture, shade.webp: red is the sun, green is the sky, and blue is the sun again, but without the
# shadows of trees and poles that stand less than 25 m away. Those are thrown while you play (src/view/real/shadows.js),
# sharper and by things that move. What the ground itself throws, like the kicker, always comes from here.
# Where the two maps lie in the picture is written in src/view/real/light.js.

import sys, math, time, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import cv2, numpy as np

src, keep, out = sys.argv[1:4]
AZ, EL = 254, 1.9
CLOSE = 25                                                    # meters: from here on, shadows are baked only
MAPS = {'near': (-420, -60, 460, 120, 8), 'wide': (-1080, -560, 1400, 1216, 2.5)}   # x0, z0, long, wide, pixels for a meter
SHEET, SPOT = (3712, 4072), {'near': (0, 0), 'wide': (0, 1000)}
steps = sys.argv[4:] or [f'{a}-{b}' for b in MAPS for a in ('sun', 'far', 'sky')] + ['join']
at = lambda n: os.path.join(keep, n)

def scene():
    """The ground, every tree, and a camera that looks straight down."""
    global bpy, sc, c, P, grounds, dark, bg, so, sd
    import bpy, place as P
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; p = P.read(src)
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.transparent_max_bounces = 64
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.image_settings.file_format = 'HDR'
    pl, ar = p['place'], p['around']
    # Fine where you ski, and then coarser and coarser.
    x0, z0, long, wide, _ = MAPS['near']; g = dict(p['ground']); i, j = int((x0 - g['x0']) * 4), int((z0 - g['z0']) * 4); g['y'] = g['y'][j:j + wide * 4 + 1, i:i + long * 4 + 1]; g['x0'], g['z0'] = x0, z0
    grounds = [P.grid('near', g), P.grid('ground', p['ground'], 3, (x0, x0 + long, z0, z0 + wide)), P.grid('wide', p['wide'], 1, (pl['x0'] + 1, pl['x1'] - 1, pl['z0'] + 1, pl['z1'] - 1)), P.grid('far', p['mountain'], 1, (ar['x0'] + 8, ar['x1'] - 8, ar['z0'] + 8, ar['z1'] - 8))]
    dark = bpy.data.materials.new('spruce'); dark.diffuse_color = (.01, .014, .01, 1)
    # The very spruces of the game, each of its own kind, so a shadow fits the tree that throws it.
    import spruce
    for o in spruce.plant_shadows([t for t in p['trees'] if -1420 < t[0] < 330 and -760 < t[2] < 1000], dark): o.visible_camera = False
    for t in p['posts']:
        if t['height'] > 2: upright('post', t, t['trunk'] * 2, t['trunk'] * 2, t['height'])
    for t in p['boxes']: upright('box', t, t['long'], t['wide'], t['high'], t['faces'])
    for t in p['stops']:
        if t['kind'] == 'stove': upright('hut', t, 5, 4, 3.3, t['faces'])
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam; cd.type = 'ORTHO'; cd.clip_end = 3000
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
    sd = bpy.data.lights.new('sun', 'SUN'); so = bpy.data.objects.new('sun', sd); sc.collection.objects.link(so); sd.energy = math.pi; sd.angle = math.radians(.62)
    import mathutils; so.rotation_euler = mathutils.Vector([-v for v in P.sun(AZ, EL)]).to_track_quat('-Z', 'Y').to_euler()

def upright(name, at, long, wide, high, faces=0):
    """Something that stands there and throws a shadow. Made by hand: Blender's own button for it takes a second each among so many trees."""
    a = math.radians(faces); f, r = (math.sin(a), math.cos(a)), (math.cos(a), -math.sin(a))
    v = [(at['x'] + f[0] * i * long / 2 + r[0] * j * wide / 2, -at['z'] + f[1] * i * long / 2 + r[1] * j * wide / 2, at['y'] + k * high) for k in (0, 1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    m = bpy.data.meshes.new(name); m.from_pydata(v, [], [(0, 1, 2, 3), (7, 6, 5, 4)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)]); m.materials.append(dark)
    o = bpy.data.objects.new(name, m); o.visible_camera = False; sc.collection.objects.link(o)

def material(m, toward=None, skip=0):
    """White that faces the sun wherever it lies. With `skip`, whatever is closer than that lets the light through."""
    m.use_nodes = True; t = m.node_tree; n = t.nodes; n.clear(); new = lambda k: n.new('ShaderNode' + k); o = new('OutputMaterial'); d = new('BsdfDiffuse'); d.inputs[0].default_value = (1, 1, 1, 1)
    if toward is not None: v = new('CombineXYZ'); [setattr(v.inputs[i], 'default_value', toward[i]) for i in range(3)]; t.links.new(v.outputs[0], d.inputs['Normal'])
    if not skip: t.links.new(d.outputs[0], o.inputs[0]); return m
    l, less, both, clear, mix = new('LightPath'), new('Math'), new('Math'), new('BsdfTransparent'), new('MixShader'); less.operation = 'LESS_THAN'; less.inputs[1].default_value = skip; both.operation = 'MULTIPLY'
    t.links.new(l.outputs['Ray Length'], less.inputs[0]); t.links.new(less.outputs[0], both.inputs[0]); t.links.new(l.outputs['Is Shadow Ray'], both.inputs[1])
    t.links.new(both.outputs[0], mix.inputs[0]); t.links.new(d.outputs[0], mix.inputs[1]); t.links.new(clear.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], o.inputs[0]); return m

def shoot(name, box):
    """Draws a map from above, in bands, because a large picture takes a lot of memory."""
    x0, z0, long, wide, px = box; cam = sc.camera; cam.data.ortho_scale = long; t = time.time(); bands = []; n = math.ceil(wide * px / 1000); high = wide / n
    for k in range(n):
        cam.location = (x0 + long / 2, -(z0 + high * (k + .5)), 900); sc.render.resolution_x, sc.render.resolution_y = round(long * px), round(high * px)
        sc.render.filepath = at('band.hdr'); bpy.ops.render.render(write_still=True); bands.append(cv2.imread(at('band.hdr'), cv2.IMREAD_UNCHANGED)[..., 1])
    a = np.concatenate(bands); np.save(at(name + '-raw.npy'), a); print(name, a.shape, round(time.time() - t), 's', flush=True); return a

def bake(kind, where):
    if 'sc' not in globals(): scene()
    white = bpy.data.materials.get('ground') or bpy.data.materials.new('ground'); box = MAPS[where]
    material(white, P.sun(AZ, EL) if kind != 'sky' else None); material(dark, None, CLOSE if kind == 'far' else 0)
    for g in grounds: g.data.materials.clear(); g.data.materials.append(white)
    if kind == 'sky':
        so.hide_render = True; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1; c.max_bounces = 2; c.samples = 20; a = shoot(f'{kind}-{where}', box)
    else:
        so.hide_render = False; bg.inputs[1].default_value = 0; c.max_bounces = 0; sd.use_shadow = True; c.samples = 24 if where == 'near' else 32; a = shoot(f'{kind}-{where}', box)
        # Cycles darkens a surface that is made to face somewhere else than it does. So divide by the same picture without any shadows.
        if kind == 'sun' or not os.path.exists(at(f'free-{where}-raw.npy')): sd.use_shadow = False; c.samples = 2; shoot(f'free-{where}', box)
        free = np.load(at(f'free-{where}-raw.npy')); a = np.where(free > .02, a / np.maximum(free, .02), 0)
    print('  ', np.percentile(a, [1, 25, 50, 75, 99]).round(3)); np.save(at(f'{kind}-{where}.npy'), a.astype(np.float32))

def join():
    from PIL import Image
    sheet = np.ones((SHEET[1], SHEET[0], 3), np.float32)
    for where, (x, y) in SPOT.items():
        sun, far, sky = [np.load(at(f'{k}-{where}.npy')) for k in ('sun', 'far', 'sky')]; sky = cv2.GaussianBlur(sky, (0, 0), 1.5)
        a = np.stack([np.minimum(sun, far), sky, far], -1); a = np.clip((a - .012) / .976, 0, 1); h, w = a.shape[:2]
        p = 32; b = cv2.copyMakeBorder(a, p, p, p, p, cv2.BORDER_REPLICATE)     # the edge goes on a little, for when it is drawn small
        y0, x0 = max(y - p, 0), max(x - p, 0); b = b[y0 - (y - p):, x0 - (x - p):][:SHEET[1] - y0, :SHEET[0] - x0]; sheet[y0:y0 + b.shape[0], x0:x0 + b.shape[1]] = b
    # Without any loss, or the edges of the shadows would leak into the sky. 48 steps are enough for a soft edge.
    q = (np.round(sheet * [48, 40, 48]) / [48, 40, 48] * 255 + .5).astype(np.uint8); f = os.path.join(out, 'shade.webp')
    Image.fromarray(q).save(f, lossless=True, quality=90, method=5); print('shade:', SHEET, os.path.getsize(f) // 1024, 'kB')

for s in steps: join() if s == 'join' else bake(*s.split('-'))
